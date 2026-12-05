using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfOfflineRepository(RitmoDb db) : IOfflineRepository
{
    public Task<WaterIntake?> GetWaterSnapshotAsync(CancellationToken ct, DateOnly day) => db.Water.AsNoTracking()
        .SingleOrDefaultAsync(row => row.Day == day, ct);
    public Task<WaterGoal?> GetWaterGoalSnapshotAsync(CancellationToken ct, DateOnly day) => db.WaterGoals.AsNoTracking()
        .SingleOrDefaultAsync(row => row.Day == day, ct);
    public Task<OfflineWrite?> FindReceiptAsync(Guid id, CancellationToken ct)
    {
        return db.Set<OfflineWrite>()
            .SingleOrDefaultAsync(row => row.Id == id, ct);
    }
    public Task<PersonalProfile?> GetProfileSnapshotAsync(CancellationToken ct)
    {
        return db.Profiles.AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == 1, ct);
    }
    public Task<DailySteps?> GetStepsSnapshotAsync(CancellationToken ct, DateOnly day)
    {
        return db.Steps.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Day == day, ct);
    }
    public Task<BodyWeight?> GetWeightSnapshotAsync(CancellationToken ct, DateOnly day)
    {
        return db.BodyWeights.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Day == day, ct);
    }
    public Task<WellnessEntry?> GetWellnessSnapshotAsync(CancellationToken ct, DateOnly day)
    {
        return db.Wellness.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Day == day, ct);
    }
    public Task<Goal?> GetGoalSnapshotAsync(CancellationToken ct, DateOnly day)
    {
        return db.Goals.AsNoTracking()
            .SingleOrDefaultAsync(r => r.Day == day, ct);
    }
    public Task<MealEntry?> GetMealSnapshotAsync(CancellationToken ct, Guid id)
    {
        return db.Meals.AsNoTracking()
            .Include(m => m.Ingredients.OrderBy(i => i.Position))
            .SingleOrDefaultAsync(m => m.Id == id, ct);
    }
    public Task<Workout?> GetWorkoutSnapshotAsync(CancellationToken ct, Guid id)
    {
        return db.Workouts.AsNoTracking()
            .Include(w => w.Exercises.OrderBy(e => e.Position))

            .ThenInclude(e => e.CompletedSets.OrderBy(s => s.Number))
            .SingleOrDefaultAsync(w => w.Id == id, ct);
    }
}

