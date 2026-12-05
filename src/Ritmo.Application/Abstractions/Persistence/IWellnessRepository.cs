namespace Ritmo.Application.Abstractions.Persistence;

public interface IWellnessRepository
{
    ValueTask<WaterIntake?> FindWaterAsync(DateOnly day, CancellationToken ct);
    ValueTask<WaterGoal?> FindWaterGoalAsync(DateOnly day, CancellationToken ct);
    Task<WaterGoal?> EffectiveWaterGoalAsync(DateOnly day, CancellationToken ct);
    Task<List<WaterIntake>> ListWaterAsync(DateOnly start, DateOnly through, CancellationToken ct);
    ValueTask<DailySteps?> FindStepsAsync(DateOnly day, CancellationToken ct);
    ValueTask<WellnessEntry?> FindWellnessAsync(DateOnly day, CancellationToken ct);
    ValueTask<PersonalProfile?> FindProfileAsync(CancellationToken ct);
    ValueTask<BodyWeight?> FindWeightAsync(DateOnly day, CancellationToken ct);
    Task<bool> HasWeightAfterAsync(DateOnly day, CancellationToken ct);
}

