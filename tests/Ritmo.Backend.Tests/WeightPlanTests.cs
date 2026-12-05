using Ritmo;
using Ritmo.Application.Abstractions.Persistence;
using Ritmo.Application.Common;
using Ritmo.Application.Contracts;
using Ritmo.Application.Goals;
using Ritmo.Application.Wellness;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class WeightPlanTests
{
    private static readonly DateOnly InitialDay = new(2026, 11, 10);
    private static readonly DateOnly WeighInDay = new(2026, 11, 19);

    [Theory]
    [InlineData("lose", 1850, 1730)]
    [InlineData("maintain", 2450, 2330)]
    [InlineData("gain", 3050, 2930)]
    public void Recalculation_preserves_the_chosen_objective_and_macro_distribution(string mode, int originalBase, int newBase)
    {
        var reference = Reference(mode);
        var adjusted = NutritionPlanAdjustment.ForWeight(reference, WeighInDay, 90)!;

        Assert.Equal(originalBase, reference.BaseCalories);
        Assert.Equal(100, reference.WeightKg);
        Assert.Equal(InitialDay, reference.Day);
        Assert.Equal(WeighInDay, adjusted.Day);
        Assert.Equal(reference.UserId, adjusted.UserId);
        Assert.Equal(mode, adjusted.Mode);
        Assert.Equal(newBase, adjusted.BaseCalories);
        Assert.Equal(reference.Adjustment, adjusted.Adjustment);
        Assert.Equal(reference.ExerciseCredit, adjusted.ExerciseCredit);
        Assert.Equal(reference.StepCredit, adjusted.StepCredit);
        Assert.Equal(reference.WeeklyWeightChangeKg, adjusted.WeeklyWeightChangeKg);
        var expectedRatio = newBase / MacroPlan.Calories(reference.Protein, reference.Carbs, reference.Fat);
        Assert.Equal(newBase, MacroPlan.Calories(adjusted.Protein, adjusted.Carbs, adjusted.Fat));
        Assert.InRange(Math.Abs(adjusted.Protein - reference.Protein * expectedRatio), 0, 0.05m);
        Assert.InRange(Math.Abs(adjusted.Carbs - reference.Carbs * expectedRatio), 0, 0.05m);
        Assert.InRange(Math.Abs(adjusted.Fat - reference.Fat * expectedRatio), 0, 0.05m);
    }

    [Fact]
    public void Equal_weight_does_not_recalculate_and_invalid_reference_does_not_invent_a_plan()
    {
        var reference = Reference();
        Assert.Null(NutritionPlanAdjustment.ForWeight(reference, WeighInDay, reference.WeightKg));
        reference.WeightKg = 0;
        Assert.Null(NutritionPlanAdjustment.ForWeight(reference, WeighInDay, 95));
        reference.WeightKg = 100;
        Assert.Null(NutritionPlanAdjustment.ForWeight(reference, WeighInDay, 1));
    }

    [Fact]
    public async Task Latest_weight_and_new_dated_goal_are_committed_together_without_changing_the_original()
    {
        var reference = Reference();
        var fixture = new Fixture(reference);

        var result = await fixture.UseCases.SaveWeight(WeighInDay, new(90), CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Single(fixture.Weights);
        Assert.Equal(90, fixture.Weights[WeighInDay].WeightKg);
        Assert.Equal(2, fixture.Goals.Count);
        Assert.Equal(1850, reference.BaseCalories);
        Assert.Equal(100, reference.WeightKg);
        Assert.Equal(1730, fixture.Goals.Single(g => g.Day == WeighInDay).BaseCalories);
        Assert.Equal(1, fixture.Commits);
    }

    [Fact]
    public async Task Correcting_the_latest_weight_reuses_the_dated_goal_and_replaying_it_is_idempotent()
    {
        var fixture = new Fixture(Reference());
        await fixture.UseCases.SaveWeight(WeighInDay, new(90), CancellationToken.None);
        await fixture.UseCases.SaveWeight(WeighInDay, new(95), CancellationToken.None);
        var adjusted = fixture.Goals.Single(g => g.Day == WeighInDay);
        var maintenance = adjusted.MaintenanceCalories;
        var protein = adjusted.Protein;
        await fixture.UseCases.SaveWeight(WeighInDay, new(95), CancellationToken.None);

        Assert.Equal(2, fixture.Goals.Count);
        Assert.Single(fixture.Weights);
        Assert.Equal(95, adjusted.WeightKg);
        Assert.Equal(2390, maintenance);
        Assert.Equal(maintenance, adjusted.MaintenanceCalories);
        Assert.Equal(protein, adjusted.Protein);
        Assert.Equal(1850, fixture.Goals[0].BaseCalories);
    }

    [Fact]
    public async Task Historical_measurements_do_not_reset_the_plan_based_on_a_newer_weight()
    {
        var fixture = new Fixture(Reference());
        await fixture.UseCases.SaveWeight(WeighInDay, new(95), CancellationToken.None);
        var latestGoal = fixture.Goals.Single(g => g.Day == WeighInDay);
        await fixture.UseCases.SaveWeight(WeighInDay.AddDays(-1), new(110), CancellationToken.None);

        Assert.Equal(2, fixture.Weights.Count);
        Assert.Equal(2, fixture.Goals.Count);
        Assert.Equal(95, latestGoal.WeightKg);
        Assert.Equal(1790, latestGoal.BaseCalories);
    }

    [Fact]
    public async Task Weighing_without_a_goal_does_not_create_an_unsolicited_objective()
    {
        var fixture = new Fixture();
        var result = await fixture.UseCases.SaveWeight(WeighInDay, new(105.3m), CancellationToken.None);

        Assert.True(result.IsSuccess);
        Assert.Empty(fixture.Goals);
        Assert.Single(fixture.Weights);
        Assert.Equal(1, fixture.Commits);
    }

    [Fact]
    public async Task A_scheduled_manual_goal_is_preserved_when_adjusting_an_earlier_day()
    {
        var reference = Reference();
        var scheduled = Reference("gain");
        scheduled.Day = WeighInDay.AddDays(7);
        var fixture = new Fixture(reference, scheduled);
        await fixture.UseCases.SaveWeight(WeighInDay, new(95), CancellationToken.None);

        Assert.Equal(3, fixture.Goals.Count);
        Assert.Equal(3050, scheduled.BaseCalories);
        Assert.Equal(100, scheduled.WeightKg);
    }

    [Fact]
    public async Task Invalid_weight_cannot_change_the_measurement_or_goal()
    {
        var fixture = new Fixture(Reference());
        var result = await fixture.UseCases.SaveWeight(WeighInDay, new(0), CancellationToken.None);

        Assert.Equal(FailureKind.Validation, result.Error?.Kind);
        Assert.Empty(fixture.Weights);
        Assert.Single(fixture.Goals);
        Assert.Equal(0, fixture.Commits);
    }

    [Fact]
    public void Automatic_adjustment_does_not_reduce_targets_below_its_floor_or_an_existing_lower_custom_target()
    {
        Assert.Null(NutritionPlanAdjustment.ForWeight(Reference(), WeighInDay, 60));
        var custom = Reference();
        custom.MaintenanceCalories = 1900;
        Assert.Null(NutritionPlanAdjustment.ForWeight(custom, WeighInDay, 99));
        Assert.NotNull(NutritionPlanAdjustment.ForWeight(custom, WeighInDay, 101));
    }

    private static Goal Reference(string mode = "lose") => new()
    {
        UserId = Guid.NewGuid(),
        Day = InitialDay,
        Mode = mode,
        MaintenanceCalories = 2450,
        Adjustment = mode == "maintain" ? 0 : 600,
        WeightKg = 100,
        Protein = 180,
        Carbs = 125,
        Fat = 70,
        ExerciseCredit = 50,
        StepCredit = 25,
        WeeklyWeightChangeKg = mode == "maintain" ? null : 0.5m
    };

    private sealed class Fixture
    {
        public List<Goal> Goals
        {
            get;
        }
        public Dictionary<DateOnly, BodyWeight> Weights { get; } = [];
        public int Commits
        {
            get; private set;
        }
        public WellnessUseCases UseCases
        {
            get;
        }

        public Fixture(params Goal[] goals)
        {
            Goals = [.. goals];
            var user = goals.FirstOrDefault()?.UserId ?? Guid.NewGuid();
            var wellness = StubProxy.For<IWellnessRepository>((method, arguments) => method.Name switch
            {
                nameof(IWellnessRepository.FindWeightAsync) => new ValueTask<BodyWeight?>(Weights.GetValueOrDefault((DateOnly)arguments![0]!)),
                nameof(IWellnessRepository.HasWeightAfterAsync) => Task.FromResult(Weights.Keys.Any(day => day > (DateOnly)arguments![0]!)),
                _ => throw new InvalidOperationException(method.Name)
            });
            var repository = StubProxy.For<IGoalsRepository>((method, arguments) => method.Name switch
            {
                nameof(IGoalsRepository.GetEffectiveGoalForUpdateAsync) => Task.FromResult(Goals.Where(g => g.Day <= (DateOnly)arguments![0]!).MaxBy(g => g.Day)),
                _ => throw new InvalidOperationException(method.Name)
            });
            var session = StubProxy.For<IRitmoSession>((method, arguments) => method.Name switch
            {
                "get_CurrentUserId" => user,
                "get_Goals" => repository,
                "get_Wellness" => wellness,
                nameof(IRitmoSession.Add) => Add(arguments![0]!),
                nameof(IRitmoSession.SaveChangesAsync) => Task.FromResult(++Commits),
                _ => throw new InvalidOperationException(method.Name)
            });
            UseCases = new WellnessUseCases(session, new GoalUseCases(session));
        }

        private object? Add(object entity)
        {
            if (entity is Goal goal)
                Goals.Add(goal);
            else if (entity is BodyWeight weight)
                Weights.Add(weight.Day, weight);
            else
                throw new InvalidOperationException(entity.GetType().Name);
            return null;
        }
    }
}
