using System.Net;
using System.Security.Cryptography;
using Ritmo;
using Ritmo.Infrastructure.Notifications;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class WebPushTransportTests
{
    [Theory]
    [InlineData("https://fcm.googleapis.com/fcm/send/test", true)]
    [InlineData("https://web.push.apple.com/test", true)]
    [InlineData("https://updates.push.services.mozilla.com/test", true)]
    [InlineData("https://fcm.googleapis.com.evil.example/test", false)]
    [InlineData("http://fcm.googleapis.com/test", false)]
    [InlineData("https://localhost/test", false)]
    [InlineData("https://127.0.0.1/test", false)]
    [InlineData("https://fcm.googleapis.com:8443/test", false)]
    public void Endpoints_are_restricted_to_real_https_push_services(string endpoint, bool allowed) =>
        Assert.Equal(allowed, StandardWebPushSender.IsAllowedEndpoint(endpoint));

    [Fact]
    public async Task Push_uses_encrypted_aes128gcm_vapid_and_no_plaintext_payload()
    {
        var (options, device) = Keys();
        var handler = new CaptureHandler(HttpStatusCode.Created);
        var sender = new StandardWebPushSender(new HttpClient(handler), options);
        Assert.True(sender.Configuration.Configured);
        var result = await sender.Send(device, new
        {
            body = "Un mensaje privado de prueba"
        }, CancellationToken.None);
        Assert.True(result.Success);
        Assert.Equal("aes128gcm", handler.Encoding);
        Assert.DoesNotContain("Un mensaje privado de prueba", System.Text.Encoding.UTF8.GetString(handler.Bytes!));
        Assert.True(handler.Authorization?.StartsWith("vapid ", StringComparison.OrdinalIgnoreCase), "The modern VAPID authentication scheme is required.");
    }

    [Theory]
    [InlineData(410, true, 0)]
    [InlineData(404, true, 0)]
    [InlineData(429, false, 600)]
    [InlineData(503, false, 600)]
    public async Task Expired_subscriptions_and_retry_after_are_classified(int status, bool expired, int expectedRetry)
    {
        var (options, device) = Keys();
        var handler = new CaptureHandler((HttpStatusCode)status);
        var sender = new StandardWebPushSender(new HttpClient(handler), options);
        var result = await sender.Send(device, new
        {
            body = "Prueba"
        }, CancellationToken.None);
        Assert.False(result.Success);
        Assert.Equal(expired, result.Expired);
        Assert.Equal(status, result.StatusCode);
        if (expectedRetry > 0)
            Assert.Equal(expectedRetry, result.RetryAfterSeconds);
    }

    private static (NotificationOptions, DeviceSubscription) Keys()
    {
        using var vapid = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var key = vapid.ExportParameters(true);
        using var subscriber = ECDiffieHellman.Create(ECCurve.NamedCurves.nistP256);
        var pub = subscriber.ExportParameters(false);
        string Public(ECPoint point) => Encode([4, .. point.X!, .. point.Y!]);
        return (new()
        {
            PublicKey = Public(key.Q),
            PrivateKey = Encode(key.D!),
            Subject = "mailto:ritmo-test@example.invalid"
        },
            new()
            {
                Endpoint = "https://fcm.googleapis.com/fcm/send/test",
                EndpointHash = "test",
                Name = "Prueba",
                PasswordVersion = "test",
                P256dh = Public(pub.Q),
                Auth = Encode(RandomNumberGenerator.GetBytes(16))
            });
    }
    private static string Encode(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    private sealed class CaptureHandler(HttpStatusCode status) : HttpMessageHandler
    {
        public string? Encoding; public string? Authorization; public byte[]? Bytes;
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Encoding = request.Content!.Headers.ContentEncoding.Single();
            Authorization = request.Headers.Authorization?.ToString();
            Bytes = await request.Content.ReadAsByteArrayAsync(ct);
            var result = new HttpResponseMessage(status) { Content = new StringContent("") };
            result.Headers.RetryAfter = new(TimeSpan.FromMinutes(10));
            return result;
        }
    }
}
