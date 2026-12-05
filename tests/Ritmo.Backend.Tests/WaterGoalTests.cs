using Ritmo;
using Xunit;

namespace Ritmo.Backend.Tests;

public class WaterGoalTests
{
    [Fact]
    public void Target_is_proportional_to_training_and_remaining_walking_steps()
    {
        var goal = new WaterGoal();
        Assert.Equal(new WaterTarget(2000, 500, 100, 2600), goal.Calculate(60, 4000));
        Assert.Equal(new WaterTarget(2000, 167, 250, 2417), goal.Calculate(20, 10000));
    }

    [Fact]
    public void Activity_is_capped_and_adjustments_can_be_disabled()
    {
        Assert.Equal(new WaterTarget(2000, 2000, 1000, 5000), new WaterGoal().Calculate(1000, 100000));
        Assert.Equal(new WaterTarget(2300, 0, 0, 2300), new WaterGoal { BaseMl = 2300, TrainingHourMl = 0, ThousandStepsMl = 0 }.Calculate(60, 10000));
        Assert.Equal(new WaterTarget(2000, 0, 0, 2000), new WaterGoal().Calculate(-1, -100));
    }
}
