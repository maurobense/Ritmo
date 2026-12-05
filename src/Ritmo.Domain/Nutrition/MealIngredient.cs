using System.Text.Json.Serialization;
namespace Ritmo;

public class MealIngredient
{
    public Guid Id { get; set; } = Guid.NewGuid();
    [JsonIgnore]
    public int Position
    {
        get; set;
    }
    public required string Name
    {
        get; set;
    }
    public required string Unit
    {
        get; set;
    }
    public decimal ReferenceAmount
    {
        get; set;
    }
    public decimal Quantity
    {
        get; set;
    }
    public required Nutrients Nutrition
    {
        get; set;
    }
}

