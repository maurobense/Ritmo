namespace Ritmo.Application.Abstractions.Persistence;

public interface IOfflineRepository
{
    Task<WaterIntake?> GetWaterSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<WaterGoal?> GetWaterGoalSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<OfflineWrite?> FindReceiptAsync(Guid id, CancellationToken ct);
    Task<PersonalProfile?> GetProfileSnapshotAsync(CancellationToken ct);
    Task<DailySteps?> GetStepsSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<BodyWeight?> GetWeightSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<WellnessEntry?> GetWellnessSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<Goal?> GetGoalSnapshotAsync(CancellationToken ct, DateOnly day);
    Task<MealEntry?> GetMealSnapshotAsync(CancellationToken ct, Guid id);
    Task<Workout?> GetWorkoutSnapshotAsync(CancellationToken ct, Guid id);
}

