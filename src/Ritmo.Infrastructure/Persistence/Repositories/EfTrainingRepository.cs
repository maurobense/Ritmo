using Microsoft.EntityFrameworkCore;
namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfTrainingRepository(RitmoDb db) : ITrainingRepository
{
    public Task<Routine?> FindRoutineDayAsync(Guid? id, CancellationToken ct) => db.Routines.FirstOrDefaultAsync(d => d.Id == id, ct);

    public Task LoadRoutineExercisesAsync(CancellationToken ct, Routine day) => db.Entry(day).Collection(r => r.Exercises).LoadAsync(ct);

    public Task<RoutinePlan?> GetActivePlanAsync(CancellationToken ct)
    {
        return db.RoutinePlans.Include(p => p.Days)
            .FirstOrDefaultAsync(p => p.IsActive, ct);
    }
    public Task<bool> HasWeekdayConflictAsync(
        RoutineInput input,
        CancellationToken ct,
        Routine day,
        Guid? planId)
    {
        return db.Routines.AnyAsync(d => d.RoutinePlanId == planId && d.Weekday == input.Weekday && d.Id != day.Id, ct);
    }
    public Task<RoutinePlan?> GetPlanWithExercisesAsync(Guid? id, CancellationToken ct)
    {
        return db.RoutinePlans.Include(p => p.Days)
            .ThenInclude(d => d.Exercises)

            .FirstOrDefaultAsync(p => p.Id == id, ct);
    }
    public Task<bool> HasActivePlanAsync(CancellationToken ct) => db.RoutinePlans.AnyAsync(p => p.IsActive, ct);

    public Task<RoutinePlan?> FindPlanAsync(Guid id, CancellationToken ct) => db.RoutinePlans.FirstOrDefaultAsync(p => p.Id == id, ct);

    public Task<int> DeactivatePlansAsync(CancellationToken ct)
    {
        return db.RoutinePlans.Where(p => p.IsActive).ExecuteUpdateAsync(update => update.SetProperty(p => p.IsActive, false), ct);
    }
    public Task<int> DeleteSingleDayPlanAsync(Guid id, CancellationToken ct)
    {
        return db.RoutinePlans
            .Where(p => p.Days.Count == 1 && p.Days.Any(d => d.Id == id)).ExecuteDeleteAsync(ct);
    }
    public Task<Workout?> FindWorkoutAsync(Guid? id, CancellationToken ct) => db.Workouts.FirstOrDefaultAsync(w => w.Id == id, ct);

    public Task LoadWorkoutExercisesAsync(CancellationToken ct, Workout workout)
    {
        return db.Entry(workout).Collection(w => w.Exercises).LoadAsync(ct);
    }
    public Task<Routine?> GetRoutineForWorkoutAsync(CancellationToken ct, Guid routineId)
    {
        return db.Routines.Include(d => d.Exercises)
            .FirstOrDefaultAsync(d => d.Id == routineId, ct);
    }
    public Task<Workout?> FindCardioSessionAsync(Guid? id, CancellationToken ct) => db.Workouts.FirstOrDefaultAsync(w => w.Id == id, ct);


}

