using System.Text.Json.Serialization;
namespace Ritmo;

public sealed class MealPlanItem : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateOnly Day
    {
        get; set;
    }
    public required string MealType
    {
        get; set;
    }
    public Guid RecipeId
    {
        get; set;
    }
    [JsonIgnore] public Recipe Recipe { get; set; } = null!;
    public decimal Servings
    {
        get; set;
    }
}
