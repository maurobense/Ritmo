using System.Text.Json.Serialization;
namespace Ritmo;

public sealed class OfflineWrite : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id
    {
        get; set;
    }
    public required string RequestHash
    {
        get; set;
    }
    public required string Response
    {
        get; set;
    }
    public int Status
    {
        get; set;
    }
}

