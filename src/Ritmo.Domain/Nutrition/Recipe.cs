using System.Text.Json.Serialization;
namespace Ritmo;

public class Recipe : IUserRecord
{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Name
    {
        get; set;
    }
    public decimal Servings
    {
        get; set;
    }
    public bool IsPublic
    {
        get; set;
    }
    public Guid? SourceRecipeId
    {
        get; set;
    }
    public string? SourceSignature
    {
        get; set;
    }
    public string? SourceAuthor
    {
        get; set;
    }
    public List<Ingredient> Ingredients { get; set; } = [];
}

