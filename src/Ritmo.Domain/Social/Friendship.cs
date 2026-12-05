using System.Text.Json.Serialization;
namespace Ritmo;

public class Friendship
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RequesterId
    {
        get; set;
    }
    public Guid RecipientId
    {
        get; set;
    }
    public Guid PairFirstId
    {
        get; set;
    }
    public Guid PairSecondId
    {
        get; set;
    }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? AcceptedAt
    {
        get; set;
    }
}

