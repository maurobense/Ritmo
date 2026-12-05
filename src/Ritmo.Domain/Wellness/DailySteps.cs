using System.Text.Json.Serialization;
namespace Ritmo;

public class DailySteps : IUserRecord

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
    public int TotalSteps
    {
        get; set;
    }
    [JsonIgnore]
    public int WorkoutSteps
    {
        get; set;
    }
}

