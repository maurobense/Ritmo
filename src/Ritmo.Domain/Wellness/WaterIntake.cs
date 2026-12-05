using System.Text.Json.Serialization;

namespace Ritmo;

public class WaterIntake : IUserRecord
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
    public int TotalMl
    {
        get; set;
    }
    public int TargetMl { get; set; } = 2000;
}
