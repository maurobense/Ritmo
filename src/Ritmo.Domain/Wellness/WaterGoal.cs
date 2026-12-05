using System.Text.Json.Serialization;

namespace Ritmo;

public class WaterGoal : IUserRecord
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
    public int BaseMl { get; set; } = 2000;
    public int TrainingHourMl { get; set; } = 500;
    public int ThousandStepsMl { get; set; } = 25;

    public WaterTarget Calculate(decimal trainingMinutes, int walkingSteps)
    {
        var training = Math.Min(2000, (int)Math.Round(Math.Max(0, trainingMinutes) * TrainingHourMl / 60, MidpointRounding.AwayFromZero));
        var walking = Math.Min(1000, (int)Math.Round(Math.Max(0, walkingSteps) * ThousandStepsMl / 1000m, MidpointRounding.AwayFromZero));
        return new WaterTarget(BaseMl, training, walking, BaseMl + training + walking);
    }
}

public record WaterTarget(int BaseMl, int TrainingMl, int StepsMl, int TotalMl);
