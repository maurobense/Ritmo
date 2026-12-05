using System.Text.Json.Serialization;
namespace Ritmo;

public class MealEntry : IUserRecord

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
    public required string Name
    {
        get; set;
    }
    public decimal Quantity
    {
        get; set;
    }
    public decimal ReferenceAmount
    {
        get; set;
    }
    public required string Unit
    {
        get; set;
    }
    public required Nutrients Nutrition
    {
        get; set;
    }
    public List<MealIngredient> Ingredients { get; set; } = [];
    public Nutrients Total => Nutrition.Scale(Quantity / ReferenceAmount).Rounded();
}

