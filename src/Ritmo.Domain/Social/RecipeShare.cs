using System.Text.Json.Serialization;
namespace Ritmo;

public class RecipeShare
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid SenderId
    {
        get; set;
    }
    public Guid RecipientId
    {
        get; set;
    }
    public Guid SourceRecipeId
    {
        get; set;
    }
    public required string SourceSignature
    {
        get; set;
    }
    public required string Snapshot
    {
        get; set;
    }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? SeenAt
    {
        get; set;
    }
}

