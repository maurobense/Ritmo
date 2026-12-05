using System.Text.Json.Serialization;
namespace Ritmo;

public class Food : IUserRecord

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
    public bool IsArchived
    {
        get; set;
    }
}

