using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfConnectRepository(RitmoDb db) : IConnectRepository
{
    public Task<BodyWeight?> GetLatestWeightAsync(CancellationToken ct, DateOnly today)
    {
        return db.BodyWeights.AsNoTracking().Where(w => w.Day <= today)
            .OrderByDescending(w => w.Day)
            .FirstOrDefaultAsync(ct);
    }
    public Task<PersonalProfile?> GetProfileAsync(CancellationToken ct) => db.Profiles.AsNoTracking().FirstOrDefaultAsync(ct);

    public Task<Goal?> GetEffectiveGoalAsync(CancellationToken ct, DateOnly today)
    {
        return db.Goals.AsNoTracking().Where(g => g.Day <= today)
            .OrderByDescending(g => g.Day)
            .FirstOrDefaultAsync(ct);
    }
    public Task<List<RoutinePlan>> ListExportPlansAsync(CancellationToken ct)
    {
        return db.RoutinePlans.AsNoTracking().OrderByDescending(p => p.IsActive)
            .ThenBy(p => p.Name)
            .Take(20)

            .Include(p => p.Days.OrderBy(d => d.Position))
            .ThenInclude(d => d.Exercises.OrderBy(e => e.Position))
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<List<Recipe>> ListExportRecipesAsync(CancellationToken ct)
    {
        return db.Recipes.AsNoTracking().OrderBy(r => r.Name).Take(20)

            .Include(r => r.Ingredients.OrderBy(i => i.Position))
            .ThenInclude(i => i.Food)
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<List<RoutinePlan>> ListPlansForImportAsync(CancellationToken ct)
    {
        return db.RoutinePlans.Include(p => p.Days.OrderBy(d => d.Position))

            .ThenInclude(d => d.Exercises.OrderBy(e => e.Position))
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<Workout?> FindWorkoutForLoadAsync(
        Routine day,
        Exercise exercise,
        ConnectLoadPoint point,
        CancellationToken ct)
    {
        return db.Workouts
            .Where(w => w.RoutineId == day.Id && w.Day == point.Day)

            .Include(w => w.Exercises)
            .ThenInclude(e => e.CompletedSets)
            .AsSplitQuery()

            .OrderByDescending(w => w.RecordedAt)
            .FirstOrDefaultAsync(w => w.Exercises.Any(e => e.RoutineExerciseId == exercise.Id), ct);
    }
    public Task<SheetLoad?> FindSheetLoadAsync(
        Routine day,
        Exercise exercise,
        ConnectLoadPoint point,
        CancellationToken ct)
    {
        return db.SheetLoads
            .SingleOrDefaultAsync(s => s.RoutineId == day.Id && s.RoutineExerciseId == exercise.Id && s.Day == point.Day, ct);
    }
    public Task<Routine?> FindRoutineByIdAsync(Guid? id, CancellationToken ct)
    {
        return db.Routines.Include(d => d.Exercises)
            .SingleOrDefaultAsync(d => d.Id == id, ct);
    }
    public Task<List<RoutinePlan>> ListPlanNamesAsync(CancellationToken ct) => db.RoutinePlans.ToListAsync(ct);

    public Task<List<Routine>> ListRoutineDaysAsync(CancellationToken ct, Guid? resolvedPlanId)
    {
        return db.Routines.Include(d => d.Exercises)
            .Where(d => !resolvedPlanId.HasValue || d.RoutinePlanId == resolvedPlanId)
            .ToListAsync(ct);
    }
    public Task<Food?> FindFoodByIdAsync(Guid? id, CancellationToken ct) => db.Foods.SingleOrDefaultAsync(f => f.Id == id, ct);

    public Task<Food> GetTrackedFoodAsync(CancellationToken ct, Food food) => db.Foods.SingleAsync(f => f.Id == food.Id, ct);

    public Task<bool> FoodIdExistsAsync(CancellationToken ct, Guid foodId) => db.Foods.AnyAsync(f => f.Id == foodId, ct);

    public Task<bool> IsFoodUsedByAnyRecipeAsync(CancellationToken ct, Food food)
    {
        return db.Recipes.IgnoreQueryFilters().AnyAsync(r => r.Ingredients.Any(i => i.FoodId == food.Id), ct);
    }
    public Task<List<Recipe>> ListRecipesForImportAsync(CancellationToken ct)
    {
        return db.Recipes.Include(r => r.Ingredients).ThenInclude(i => i.Food)
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<List<Recipe>> ListRecipeNamesAsync(CancellationToken ct) => db.Recipes.ToListAsync(ct);

    public ValueTask<PersonalProfile?> FindProfileForUpdateAsync(CancellationToken ct) => db.Profiles.FindAsync([db.CurrentUserId, 1], ct);

    public Task<Goal?> FindGoalForImportAsync(ConnectRecord record, CancellationToken ct)
    {
        return db.Goals.AsNoTracking()
            .SingleOrDefaultAsync(g => g.Day == record.Day, ct);
    }
    public Task<int> DeleteExpiredPreviewsAsync(CancellationToken ct, DateTimeOffset now)
    {
        return db.ConnectBatches
            .Where(b => b.SavedAt == null && b.ExpiresAt <= now).ExecuteDeleteAsync(ct);
    }
    public Task<List<ConnectBatch>> ListImportHistoryAsync(CancellationToken ct)
    {
        return db.ConnectBatches.AsNoTracking().Where(b => b.SavedAt != null)
            .OrderByDescending(b => b.SavedAt)

            .Take(25)
            .ToListAsync(ct);
    }
    public Task<ConnectBatch?> FindPreviewAsync(Guid id, CancellationToken ct) => db.ConnectBatches.SingleOrDefaultAsync(b => b.Id == id, ct);

    public Task<int> AcquireAccountLockAsync(CancellationToken ct)
    {
        return db.Database.ExecuteSqlInterpolatedAsync($"""
        DECLARE @result int;
        EXEC @result = sp_getapplock @Resource = {$"Ritmo.Connect.{db.CurrentUserId:D}"},
            @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 8000;
        IF @result < 0 THROW 51001, 'Ritmo Connect account lock was not acquired.', 1;
        """, ct);
    }
    public Task<bool> ReceiptExistsAsync(string fingerprint, CancellationToken ct)
    {
        return db.ConnectReceipts.AnyAsync(receipt => receipt.Fingerprint == fingerprint, ct);
    }
    public Task<int> DeleteReceiptAsync(string fingerprint, CancellationToken ct) =>
        db.ConnectReceipts.Where(receipt => receipt.Fingerprint == fingerprint).ExecuteDeleteAsync(ct);
    public Task<List<MealEntry>> FindPotentialDuplicateMealsAsync(
        DateOnly day,
        CancellationToken ct,
        MealEntry meal)
    {
        return db.Meals.AsNoTracking()
            .Where(m =>
            m.Day == day && m.Name == meal.Name && m.MealType == meal.MealType && m.Quantity == meal.Quantity)

            .Include(m => m.Ingredients.OrderBy(i => i.Position))
            .ToListAsync(ct);
    }
    public Task<List<Workout>> FindPotentialDuplicateWorkoutsAsync(
        DateOnly day,
        CancellationToken ct,
        Workout workout)
    {
        return db.Workouts.AsNoTracking()
            .Where(w => w.Day == day && w.Name == workout.Name
                &&
            (w.PreciseMinutes ?? w.RecordedMinutes) == workout.Minutes
                && w.WeightKg == workout.WeightKg
                && w.CardioActivity == workout.CardioActivity)

            .Include(w => w.Exercises.OrderBy(e => e.Position))
            .ThenInclude(e => e.CompletedSets.OrderBy(s => s.Number))

            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<DailySteps?> FindPreviousStepsAsync(DateOnly day, CancellationToken ct)
    {
        return db.Steps.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Day == day, ct);
    }
    public Task<BodyWeight?> FindPreviousWeightAsync(DateOnly day, CancellationToken ct)
    {
        return db.BodyWeights.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Day == day, ct);
    }
    public Task<WellnessEntry?> FindPreviousWellnessAsync(DateOnly day, CancellationToken ct)
    {
        return db.Wellness.AsNoTracking()
            .SingleOrDefaultAsync(row => row.Day == day, ct);
    }
}

