using System.Text.Json.Serialization;
namespace Ritmo;

public class BodyWeight : IUserRecord

{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public DateOnly Day
    {
        get; set;
    }
    public decimal WeightKg
    {
        get; set;
    }
}

