using Ritmo;
using Ritmo.Application.Accounts;
using Ritmo.Application.Abstractions.Persistence;
using Ritmo.Application.Notifications;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class NotificationDeliveryTests
{
    [Fact]
    public async Task Explicit_rest_alert_waits_until_due_and_bypasses_daily_reminder_limits()
    {
        var fixture = new Fixture();
        fixture.Row.Category = "rest";
        fixture.Row.DeduplicationKey = $"rest:{Guid.NewGuid():D}:{Guid.NewGuid():D}:{fixture.Clock.Now.ToUnixTimeMilliseconds()}";
        fixture.Settings.QuietStart = "14:00";
        fixture.Settings.QuietEnd = "18:00";
        fixture.PreviousSent = 4;
        fixture.Delivery.NextAttemptAt = fixture.Clock.Now.AddSeconds(60);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(0, fixture.Sender.Calls);
        fixture.Clock.Now = fixture.Clock.Now.AddSeconds(60);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("sent", fixture.Delivery.State);
        Assert.Contains("workoutId", System.Text.Json.JsonSerializer.Serialize(fixture.Sender.Payload));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task Cancelled_or_expired_rest_alert_is_not_sent(bool hidden, bool expired)
    {
        var fixture = new Fixture();
        fixture.Row.Category = "rest";
        fixture.Row.Hidden = hidden;
        if (expired)
            fixture.Row.ExpiresAt = fixture.Clock.Now;
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("cancelled", fixture.Delivery.State);
        Assert.Equal(0, fixture.Sender.Calls);
    }

    [Fact]
    public async Task Failed_rest_alert_is_not_retried_after_the_rest_has_finished()
    {
        var fixture = new Fixture();
        fixture.Row.Category = "rest";
        fixture.Row.DeduplicationKey = $"rest:{Guid.NewGuid():D}:{Guid.NewGuid():D}:{fixture.Clock.Now.ToUnixTimeMilliseconds()}";
        fixture.Sender.Result = new(false, StatusCode: 503);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("failed", fixture.Delivery.State);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(1, fixture.Sender.Calls);
    }
    [Fact]
    public async Task Transient_failure_waits_before_retry_and_success_is_not_replayed()
    {
        var fixture = new Fixture();
        fixture.Sender.Result = new(false, StatusCode: 503, RetryAfterSeconds: 600);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("pending", fixture.Delivery.State);
        Assert.Equal(1, fixture.Delivery.Attempts);
        Assert.Equal(fixture.Clock.Now.AddMinutes(10), fixture.Delivery.NextAttemptAt);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(1, fixture.Sender.Calls);
        fixture.Clock.Now = fixture.Clock.Now.AddMinutes(10);
        fixture.Sender.Result = new(true);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("sent", fixture.Delivery.State);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(2, fixture.Sender.Calls);
    }

    [Fact]
    public async Task Expired_subscription_is_disabled_and_never_retried()
    {
        var fixture = new Fixture();
        fixture.Sender.Result = new(false, true, 410);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("expired", fixture.Delivery.State);
        Assert.False(fixture.Device.Enabled);
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(1, fixture.Sender.Calls);
    }

    [Fact]
    public async Task Quiet_hours_postpone_delivery_and_opt_out_cancels_pending_push()
    {
        var fixture = new Fixture();
        fixture.Settings.QuietStart = "14:00";
        fixture.Settings.QuietEnd = "18:00";
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal(0, fixture.Sender.Calls);
        Assert.Equal(0, fixture.Delivery.Attempts);
        fixture.Clock.Now = fixture.Clock.Now.AddMinutes(16);
        fixture.Preference.Enabled = false;
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("cancelled", fixture.Delivery.State);
        Assert.Equal(0, fixture.Sender.Calls);
    }

    [Fact]
    public async Task Daily_limit_and_revoked_password_version_prevent_delivery()
    {
        var fixture = new Fixture();
        fixture.PreviousSent = 4;
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("limited", fixture.Delivery.State);
        Assert.Equal(0, fixture.Sender.Calls);
        fixture = new Fixture();
        fixture.Device.PasswordVersion = "old-password-version";
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Equal("cancelled", fixture.Delivery.State);
        Assert.Equal(0, fixture.Sender.Calls);
    }

    [Fact]
    public async Task Private_preview_is_generic_unless_the_user_explicitly_enables_details()
    {
        var fixture = new Fixture();
        await fixture.Jobs.Deliver(CancellationToken.None);
        var json = System.Text.Json.JsonSerializer.Serialize(fixture.Sender.Payload);
        Assert.DoesNotContain("Detalle personal", json);
        Assert.Contains("Ten", json);
        fixture = new Fixture();
        fixture.Settings.SensitivePreview = true;
        await fixture.Jobs.Deliver(CancellationToken.None);
        Assert.Contains("Detalle personal", System.Text.Json.JsonSerializer.Serialize(fixture.Sender.Payload));
    }

    private sealed class Fixture
    {
        public UserNotification Row
        {
            get;
        }
        public Clock Clock { get; } = new();
        public FakeSender Sender { get; } = new();
        public NotificationSettings Settings { get; } = new() { TimeZone = "UTC", PushEnabled = true, QuietStart = "00:00", QuietEnd = "00:00" };
        public NotificationPreference Preference { get; } = new() { Category = "weekly", Enabled = true, PushEnabled = true };
        public DeviceSubscription Device
        {
            get;
        } = new()
        {
            Endpoint = "test",
            EndpointHash = "test",
            P256dh = "test",
            Auth = "test",
            Name = "Dispositivo",
            PasswordVersion = AccountUseCases.PasswordVersion("current-hash")
        };
        public NotificationDelivery Delivery
        {
            get;
        }
        public NotificationJobs Jobs
        {
            get;
        }
        public int PreviousSent
        {
            get; set;
        }
        public Fixture()
        {
            var row = new UserNotification { Category = "weekly", DeduplicationKey = "one", Title = "Reporte", Body = "Detalle personal", CreatedAt = Clock.Now, ExpiresAt = Clock.Now.AddDays(1) };
            Row = row;
            Delivery = new()
            {
                NotificationId = row.Id,
                SubscriptionId = Device.Id,
                NextAttemptAt = Clock.Now
            };
            var account = new Account { Username = "Prueba", NormalizedUsername = "PRUEBA", PasswordHash = "current-hash" };
            var accounts = StubProxy.For<IAccountsRepository>((method, _) => method.Name == nameof(IAccountsRepository.FindInitializedAccountAsync)
                ? Task.FromResult<Account?>(account) : throw new InvalidOperationException(method.Name));
            var session = StubProxy.For<IRitmoSession>((method, _) => method.Name switch
            {
                "get_Accounts" => accounts,
                "get_CurrentUserId" => account.Id,
                nameof(IRitmoSession.SaveChangesAsync) => Task.FromResult(1),
                _ => throw new InvalidOperationException(method.Name)
            });
            var repository = StubProxy.For<INotificationRepository>((method, _) => method.Name switch
            {
                nameof(INotificationRepository.ClaimDispatch) => Task.FromResult(true),
                nameof(INotificationRepository.ReleaseDispatch) => Task.CompletedTask,
                nameof(INotificationRepository.Settings) => Task.FromResult<NotificationSettings?>(Settings),
                nameof(INotificationRepository.Preferences) => Task.FromResult(new List<NotificationPreference> { Preference }),
                nameof(INotificationRepository.Devices) => Task.FromResult(new List<DeviceSubscription> { Device }),
                nameof(INotificationRepository.DueDeliveries) => Task.FromResult(Delivery.State == "pending" && Delivery.NextAttemptAt <= Clock.Now ? new List<NotificationDelivery> { Delivery } : []),
                nameof(INotificationRepository.Claim) => Task.FromResult(true),
                nameof(INotificationRepository.Find) => Task.FromResult<UserNotification?>(row),
                nameof(INotificationRepository.DeliveryHistory) => Task.FromResult(new List<NotificationDelivery>()),
                nameof(INotificationRepository.SentToday) => Task.FromResult(PreviousSent),
                nameof(INotificationRepository.Unread) => Task.FromResult(1),
                _ => throw new InvalidOperationException(method.Name)
            });
            var useCases = new NotificationUseCases(session, repository, Sender, Clock);
            Jobs = new(session, repository, useCases, Sender, Clock);
        }
    }
    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = DateTimeOffset.Parse("2026-11-25T15:00:00Z");
        public override DateTimeOffset GetUtcNow() => Now;
    }
    private sealed class FakeSender : IPushSender
    {
        public PushSendResult Result { get; set; } = new(true);
        public int Calls
        {
            get; private set;
        }
        public object? Payload
        {
            get; private set;
        }
        public PushPublicConfiguration Configuration => new(true, "test", true);
        public bool AllowedEndpoint(string endpoint) => true;
        public Task<PushSendResult> Send(DeviceSubscription subscription, object payload, CancellationToken ct)
        {
            Calls++;
            Payload = payload;
            return Task.FromResult(Result);
        }
    }
}
