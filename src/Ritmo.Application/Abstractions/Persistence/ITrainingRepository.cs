namespace Ritmo.Application.Abstractions.Persistence;

public interface ITrainingRepository
{
    Task<Routine?> FindRoutineDayAsync(Guid? id, CancellationToken ct);
    Task LoadRoutineExercisesAsync(CancellationToken ct, Routine day);
    Task<RoutinePlan?> GetActivePlanAsync(CancellationToken ct);
    Task<bool> HasWeekdayConflictAsync(
        RoutineInput input,
        CancellationToken ct,
        Routine day,
        Guid? planId);
    Task<RoutinePlan?> GetPlanWithExercisesAsync(Guid? id, CancellationToken ct);
    Task<bool> HasActivePlanAsync(CancellationToken ct);
    Task<RoutinePlan?> FindPlanAsync(Guid id, CancellationToken ct);
    Task<int> DeactivatePlansAsync(CancellationToken ct);
    Task<int> DeleteSingleDayPlanAsync(Guid id, CancellationToken ct);
    Task<Workout?> FindWorkoutAsync(Guid? id, CancellationToken ct);
    Task LoadWorkoutExercisesAsync(CancellationToken ct, Workout workout);
    Task<Routine?> GetRoutineForWorkoutAsync(CancellationToken ct, Guid routineId);
    Task<Workout?> FindCardioSessionAsync(Guid? id, CancellationToken ct);
}

