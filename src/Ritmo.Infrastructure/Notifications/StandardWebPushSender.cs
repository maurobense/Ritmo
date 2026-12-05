using System.Security.Cryptography;
using System.Text.Json;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;
using Ritmo.Application.Notifications;

namespace Ritmo.Infrastructure.Notifications;

public sealed class NotificationOptions
{
    public bool WorkerEnabled { get; set; } = true;
    public string? PublicKey
    {
        get; set;
    }
    public string? PrivateKey
    {
        get; set;
    }
    public string? Subject
    {
        get; set;
    }
    public string? SchedulerToken
    {
        get; set;
    }
}

public sealed class StandardWebPushSender(HttpClient http, NotificationOptions options) : IPushSender
{
    public PushPublicConfiguration Configuration => new(ValidConfiguration(options), ValidConfiguration(options) ? options.PublicKey : null, options.WorkerEnabled);

    public static bool ValidConfiguration(NotificationOptions options)
    {
        if (string.IsNullOrWhiteSpace(options.Subject) || !(options.Subject.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase)
            || Uri.TryCreate(options.Subject, UriKind.Absolute, out var subject) && subject.Scheme == "https" && !subject.IsLoopback))
            return false;
        try
        {
            var publicKey = Decode(options.PublicKey!);
            var privateKey = Decode(options.PrivateKey!);
            if (publicKey.Length != 65 || publicKey[0] != 4 || privateKey.Length != 32)
                return false;
            using var key = ECDsa.Create(new ECParameters
            {
                Curve = ECCurve.NamedCurves.nistP256,
                D = privateKey,
                Q = new ECPoint { X = publicKey[1..33], Y = publicKey[33..65] }
            });
            byte[] probe = [1, 2, 3];
            return key.VerifyData(probe, key.SignData(probe, HashAlgorithmName.SHA256), HashAlgorithmName.SHA256);
        }
        catch (Exception error) when (error is ArgumentException or FormatException or CryptographicException or NullReferenceException) { return false; }
    }
    private static byte[] Decode(string value) => Convert.FromBase64String(value.Replace('-', '+').Replace('_', '/').PadRight((value.Length + 3) / 4 * 4, '='));

    public bool AllowedEndpoint(string endpoint) => IsAllowedEndpoint(endpoint);
    public static bool IsAllowedEndpoint(string endpoint)
    {
        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var uri) || uri.Scheme != "https" || uri.Port != 443 || uri.UserInfo.Length != 0 || uri.Fragment.Length != 0)
            return false;
        var host = uri.IdnHost.ToLowerInvariant();
        return host == "fcm.googleapis.com" || host == "updates.push.services.mozilla.com" || host == "web.push.apple.com"
            || host.EndsWith(".push.apple.com", StringComparison.Ordinal) || host.EndsWith(".notify.windows.com", StringComparison.Ordinal);
    }

    public async Task<PushSendResult> Send(DeviceSubscription device, object payload, CancellationToken ct)
    {
        if (!Configuration.Configured || !AllowedEndpoint(device.Endpoint))
            return new(false, StatusCode: 400);
        try
        {
            using var authentication = new VapidAuthentication(options.PublicKey!, options.PrivateKey!) { Subject = options.Subject! };
            var client = new PushServiceClient(http) { AutoRetryAfter = false, DefaultAuthenticationScheme = VapidAuthenticationScheme.Vapid };
            var subscription = new PushSubscription
            {
                Endpoint = device.Endpoint,
                Keys = new Dictionary<string, string>
                {
                    ["p256dh"] = device.P256dh,
                    ["auth"] = device.Auth
                }
            };
            var json = JsonSerializer.Serialize(payload, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            using var document = JsonDocument.Parse(json);
            var isRest = document.RootElement.TryGetProperty("rest", out var rest) && rest.ValueKind == JsonValueKind.Object;
            var ttl = isRest && rest.TryGetProperty("expiresAt", out var expires)
                ? (int)Math.Clamp((DateTimeOffset.FromUnixTimeMilliseconds(expires.GetInt64()) - DateTimeOffset.UtcNow).TotalSeconds, 0, 90) : 3600;
            var message = new PushMessage(json)
            {
                TimeToLive = ttl,
                Urgency = isRest ? PushMessageUrgency.High : PushMessageUrgency.Normal
            };
            await client.RequestPushMessageDeliveryAsync(subscription, message, authentication, ct);
            return new(true, StatusCode: 201);
        }
        catch (PushServiceClientException error)
        {
            var status = (int)error.StatusCode;
            var retry = error.Headers?.RetryAfter?.Delta?.TotalSeconds;
            if (retry is null && error.Headers?.RetryAfter?.Date is { } date)
                retry = (date - DateTimeOffset.UtcNow).TotalSeconds;
            return new(false, status is 404 or 410, status, retry is null ? null : (int)Math.Clamp(retry.Value, 60, 3600));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { return new(false); }
        catch (HttpRequestException) { return new(false); }
        catch (Exception error) when (error is ArgumentException or CryptographicException or FormatException) { return new(false, true, 400); }
    }
}
