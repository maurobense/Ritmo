using System.Text.Json.Serialization;
namespace Ritmo;

public class Ingredient
{
    [JsonIgnore] public Guid Id { get; set; } = Guid.NewGuid();
    [JsonIgnore]
    public int Position
    {
        get; set;
    }
    public Guid FoodId
    {
        get; set;
    }
    public required Food Food
    {
        get; set;
    }
    public decimal Quantity
    {
        get; set;
    }
}

