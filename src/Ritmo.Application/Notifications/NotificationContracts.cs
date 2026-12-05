namespace Ritmo.Application.Notifications;

public sealed record PreferenceInput(string Category, bool Enabled, bool PushEnabled, string[] Times, int Days);
public sealed record NotificationSettingsInput(string TimeZone, bool PushEnabled, bool SensitivePreview,
    string QuietStart, string QuietEnd, int MaxDailyPush, PreferenceInput[] Preferences);
public sealed record SubscriptionKeys(string P256dh, string Auth);
public sealed record SubscriptionInput(Guid DeviceId, string Name, string Endpoint, SubscriptionKeys Keys, long? ExpirationTime);
public sealed record NotificationReadInput(Guid[]? Ids);
public sealed record DeviceInput(Guid DeviceId);
public sealed record RestTimerInput(Guid DeviceId, Guid WorkoutId, long Revision, DateTimeOffset? EndsAt);
public sealed record PushPublicConfiguration(bool Configured, string? PublicKey, bool WorkerEnabled);
public sealed record PushSendResult(bool Success, bool Expired = false, int? StatusCode = null, int? RetryAfterSeconds = null);
public interface IPushSender
{
    PushPublicConfiguration Configuration
    {
        get;
    }
    bool AllowedEndpoint(string endpoint);
    Task<PushSendResult> Send(DeviceSubscription subscription, object payload, CancellationToken ct);
}

public sealed record NotificationSnapshot(List<Workout> Workouts, List<MealEntry> Meals, List<BodyWeight> Weights,
    List<WellnessEntry> Wellness, List<WaterIntake> Water, List<DailySteps> Steps, List<Goal> Goals,
    List<RoutinePlan> Plans, List<SheetLoad> Loads, List<WaterGoal>? WaterGoals = null);


public interface INotificationRepository
{
    Task<NotificationSettings?> Settings(CancellationToken ct);
    Task<List<NotificationPreference>> Preferences(CancellationToken ct);
    Task<List<DeviceSubscription>> Devices(CancellationToken ct);
    Task<bool> EndpointOwnedByAnother(string hash, CancellationToken ct);
    Task<List<UserNotification>> Inbox(int take, DateTimeOffset? before, CancellationToken ct);
    Task<int> Unread(CancellationToken ct);
    Task MarkRead(Guid[]? ids, DateTimeOffset now, CancellationToken ct);
    Task<UserNotification?> Find(Guid id, CancellationToken ct);
    Task<bool> Exists(string key, CancellationToken ct);
    Task<List<UserNotification>> RestEvents(string prefix, CancellationToken ct);
    Task<List<AutomaticReport>> Reports(CancellationToken ct);
    Task<NotificationSnapshot> Snapshot(DateOnly through, CancellationToken ct);
    Task<List<Guid>> DueUsers(DateTimeOffset now, CancellationToken ct);
    Task<List<NotificationDelivery>> DueDeliveries(DateTimeOffset now, CancellationToken ct);
    Task<bool> Claim(Guid id, Guid lease, DateTimeOffset now, CancellationToken ct);
    Task<bool> ClaimDispatch(Guid lease, DateTimeOffset now, CancellationToken ct);
    Task ReleaseDispatch(Guid lease, CancellationToken ct);
    Task<int> SentToday(DateTimeOffset since, DateTimeOffset until, CancellationToken ct);
    Task<List<NotificationDelivery>> DeliveryHistory(CancellationToken ct);
    Task Cleanup(DateTimeOffset now, CancellationToken ct);
}
