using Ritmo;
using Xunit;

namespace Ritmo.Backend.Tests;

public class MacroPlanTests
{
    [Theory]
    [InlineData(1538, 140, 132, 50)]
    [InlineData(1826, 158, 108.6, 84.9)]
    [InlineData(2050, 150, 200, 50)]
    [InlineData(2501, 180, 125, 70)]
    [InlineData(3001, 180, 125, 70)]
    [InlineData(1701, 150, 200, 0)]
    [InlineData(1701, 150, 0, 50)]
    [InlineData(1701, 0, 150, 50)]
    public void Targets_close_the_budget_and_keep_the_selected_calorie_distribution(int calories, decimal protein, decimal carbs, decimal fat)
    {
        var result = MacroPlan.Fit(calories, protein, carbs, fat)!;
        Assert.Equal(calories, MacroPlan.Calories(result.Protein, result.Carbs, result.Fat));
        var ratio = calories / MacroPlan.Calories(protein, carbs, fat);
        Assert.InRange(Math.Abs(result.Protein - protein * ratio), 0, .051m);
        Assert.InRange(Math.Abs(result.Carbs - carbs * ratio), 0, .051m);
        Assert.InRange(Math.Abs(result.Fat - fat * ratio), 0, .021m);
    }

    [Fact]
    public void Missing_macros_do_not_invent_a_distribution_and_saved_goals_require_matching_energy()
    {
        Assert.Null(MacroPlan.Fit(1800, 0, 0, 0));
        Assert.True(MacroPlan.Matches(1538, 140, 132, 50));
        Assert.False(MacroPlan.Matches(1538, 148.9m, 208.3m, 61.5m));
        Assert.True(MacroPlan.Matches(2001, 0, 0, MacroPlan.Fit(2001, 0, 0, 100)!.Fat));
    }

    [Fact]
    public void Activity_targets_do_not_compound_or_modify_the_saved_base_plan()
    {
        var goal = new Goal { Mode = "lose", MaintenanceCalories = 2150, Adjustment = 300, Protein = 150, Carbs = 200, Fat = 50 };
        var active = MacroPlan.ForGoal(goal, 2150)!;
        var repeat = MacroPlan.ForGoal(goal, 2150)!;
        Assert.Equal(active, repeat);
        Assert.Equal(150, goal.Protein);
        Assert.Equal(300, goal.Adjustment);
        Assert.Equal(2150, goal.MaintenanceCalories);
        Assert.Equal(1850, MacroPlan.ForGoal(goal, goal.BaseCalories)!.Calories);
        Assert.Equal(2150, MacroPlan.Calories(active.Protein, active.Carbs, active.Fat));
    }
}
