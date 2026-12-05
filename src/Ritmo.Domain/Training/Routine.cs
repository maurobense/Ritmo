using System.Text.Json.Serialization;
namespace Ritmo;

public class Routine : IUserRecord

{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid RoutinePlanId
    {
        get; set;
    }
    public required string Name
    {
        get; set;
    }
    public int? Weekday
    {
        get; set;
    }
    [JsonIgnore]
    public int Position
    {
        get; set;
    }
    public List<Exercise> Exercises { get; set; } = [];
}

