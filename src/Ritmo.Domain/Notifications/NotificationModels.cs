using System.Text.Json.Serialization;

namespace Ritmo;

public class NotificationSettings : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public string TimeZone { get; set; } = "America/Montevideo";
    public bool PushEnabled
    {
        get; set;
    }
    public bool SensitivePreview
    {
        get; set;
    }
    public string QuietStart { get; set; } = "22:00";
    public string QuietEnd { get; set; } = "08:00";
    public int MaxDailyPush { get; set; } = 4;
    public DateTimeOffset NextScanAt
    {
        get; set;
    }
    public DateTimeOffset? LastEvaluatedAt
    {
        get; set;
    }
    [JsonIgnore]
    public string? RoutineFingerprint
    {
        get; set;
    }
    [JsonIgnore]
    public Guid? DispatchLease
    {
        get; set;
    }
    [JsonIgnore]
    public DateTimeOffset? DispatchUntil
    {
        get; set;
    }
}

public class NotificationPreference : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public required string Category
    {
        get; set;
    }
    public bool Enabled
    {
        get; set;
    }
    public bool PushEnabled { get; set; } = true;
    public string Times { get; set; } = "09:00";
    public int Days { get; set; } = 127; // bit 0 Sunday ... bit 6 Saturday
}

public class DeviceSubscription : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid DeviceId
    {
        get; set;
    }
    public required string Name
    {
        get; set;
    }
    [JsonIgnore]
    public required string Endpoint
    {
        get; set;
    }
    [JsonIgnore]
    public required string EndpointHash
    {
        get; set;
    }
    [JsonIgnore]
    public required string P256dh
    {
        get; set;
    }
    [JsonIgnore]
    public required string Auth
    {
        get; set;
    }
    [JsonIgnore]
    public required string PasswordVersion
    {
        get; set;
    }
    public bool Enabled { get; set; } = true;
    public DateTimeOffset CreatedAt
    {
        get; set;
    }
    public DateTimeOffset LastSeenAt
    {
        get; set;
    }
    public DateTimeOffset? ExpiresAt
    {
        get; set;
    }
}

public class UserNotification : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string DeduplicationKey
    {
        get; set;
    }
    public required string Category
    {
        get; set;
    }
    public required string Title
    {
        get; set;
    }
    public required string Body
    {
        get; set;
    }
    public string Url { get; set; } = "#notificaciones";
    public Guid? ReportId
    {
        get; set;
    }
    public DateTimeOffset CreatedAt
    {
        get; set;
    }
    public DateTimeOffset ExpiresAt
    {
        get; set;
    }
    public DateTimeOffset? ReadAt
    {
        get; set;
    }
    public bool Hidden
    {
        get; set;
    }
}

public class NotificationDelivery : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid NotificationId
    {
        get; set;
    }
    public Guid SubscriptionId
    {
        get; set;
    }
    public string State { get; set; } = "pending";
    public int Attempts
    {
        get; set;
    }
    public DateTimeOffset NextAttemptAt
    {
        get; set;
    }
    public Guid? LeaseId
    {
        get; set;
    }
    public DateTimeOffset? LeaseUntil
    {
        get; set;
    }
    public DateTimeOffset? SentAt
    {
        get; set;
    }
    public int? StatusCode
    {
        get; set;
    }
}

public class AutomaticReport : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string ReportKey
    {
        get; set;
    }
    public required string Kind
    {
        get; set;
    }
    public required string Title
    {
        get; set;
    }
    public required string Summary
    {
        get; set;
    }
    public DateOnly From
    {
        get; set;
    }
    public DateOnly Through
    {
        get; set;
    }
    public DateTimeOffset CreatedAt
    {
        get; set;
    }
    public required string Evidence
    {
        get; set;
    }
}
