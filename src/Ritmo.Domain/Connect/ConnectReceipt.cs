using System.Text.Json.Serialization;
namespace Ritmo;

public sealed class ConnectReceipt : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public required string Fingerprint
    {
        get; set;
    }
    public Guid BatchId
    {
        get; set;
    }
}

