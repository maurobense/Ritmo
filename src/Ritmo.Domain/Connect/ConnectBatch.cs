using System.Text.Json.Serialization;
namespace Ritmo;

public sealed class ConnectBatch : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public string? AuthorizationId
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
    public DateTimeOffset? ApprovedAt
    {
        get; set;
    }
    public DateTimeOffset? SavedAt
    {
        get; set;
    }
    public string? Payload
    {
        get; set;
    }
    public string? UndoPayload
    {
        get; set;
    }
    public DateTimeOffset? UndoneAt
    {
        get; set;
    }
    public required string Rows
    {
        get; set;
    }
}

