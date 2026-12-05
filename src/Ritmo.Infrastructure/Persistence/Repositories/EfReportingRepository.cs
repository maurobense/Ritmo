using Microsoft.EntityFrameworkCore;
namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfReportingRepository(RitmoDb db) : IReportingRepository
{
    public Task<Goal?> GetEffectiveGoalAsync(DateOnly day, CancellationToken ct)
    {
        return db.Goals.AsNoTracking().Where(g => g.Day <= day)

            .OrderByDescending(g => g.Day)
            .FirstOrDefaultAsync(ct);
    }
    public Task<List<MealEntry>> ListMealsOnDateAsync(DateOnly day, CancellationToken ct)
    {
        return db.Meals.AsNoTracking().Where(m => m.Day == day)
            .Include(m => m.Ingredients.OrderBy(i => i.Position))

            .OrderBy(m => m.Id)
            .ToListAsync(ct);
    }
    public Task<List<Workout>> ListWorkoutsOnDateAsync(DateOnly day, CancellationToken ct)
    {
        return db.Workouts.AsNoTracking().Where(w => w.Day == day)

            .Include(w => w.Exercises.OrderBy(e => e.Position))
            .ThenInclude(e => e.CompletedSets.OrderBy(s => s.Number))

            .OrderBy(w => w.RecordedAt)
            .ThenBy(w => w.Id)
            .ToListAsync(ct);
    }
    public Task<DailySteps?> FindStepsOnDateAsync(DateOnly day, CancellationToken ct)
    {
        return db.Steps.AsNoTracking()
            .FirstOrDefaultAsync(s => s.Day == day, ct);
    }
    public Task<WellnessEntry?> FindWellnessOnDateAsync(DateOnly day, CancellationToken ct)
    {
        return db.Wellness.AsNoTracking()
            .FirstOrDefaultAsync(w => w.Day == day, ct);
    }
    public Task<BodyWeight?> GetLatestWeightAsync(DateOnly day, CancellationToken ct)
    {
        return db.BodyWeights.AsNoTracking().Where(w => w.Day <= day)

            .OrderByDescending(w => w.Day)
            .FirstOrDefaultAsync(ct);
    }
    public Task<PersonalProfile?> FindProfileAsync(CancellationToken ct) => db.Profiles.AsNoTracking()
        .FirstOrDefaultAsync(p => p.Id == 1, ct);

    public Task<List<Goal>> ListGoalsThroughDateAsync(DateOnly through, CancellationToken ct)
    {
        return db.Goals.AsNoTracking().Where(g => g.Day <= through)
            .OrderByDescending(g => g.Day)
            .ToListAsync(ct);
    }
    public Task<List<BodyWeight>> ListWeightsThroughDateAsync(DateOnly through, CancellationToken ct)
    {
        return db.BodyWeights.AsNoTracking().Where(w => w.Day <= through)
            .OrderByDescending(w => w.Day)
            .ToListAsync(ct);
    }
    public Task<List<BalanceMealRow>> ListMealTotalsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start)
    {
        return db.Meals.AsNoTracking()
            .Where(m => m.Day >= start && m.Day <= through)

            .Select(m => new BalanceMealRow(m.Day, m.Nutrition, m.Quantity, m.ReferenceAmount))
            .ToListAsync(ct);
    }
    public Task<List<BalanceWorkoutRow>> ListWorkoutTotalsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start)
    {
        return db.Workouts.AsNoTracking()
            .Where(w => w.Day >= start && w.Day <= through)

            .Select(w => new BalanceWorkoutRow(w.Day, w.Calories, w.CardioActivity, w.PreciseMinutes ?? w.RecordedMinutes))
            .ToListAsync(ct);
    }
    public Task<Dictionary<DateOnly, DailySteps>> GetStepsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start)
    {
        return db.Steps.AsNoTracking()
            .Where(s => s.Day >= start && s.Day <= through)

            .ToDictionaryAsync(s => s.Day, ct);
    }
    public Task<Dictionary<DateOnly, WellnessEntry>> GetWellnessInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start)
    {
        return db.Wellness.AsNoTracking()
            .Where(w => w.Day >= start && w.Day <= through)

            .ToDictionaryAsync(w => w.Day, ct);
    }
    public Task<List<Recipe>> ListRecipesWithIngredientsAsync(CancellationToken ct)
    {
        return db.Recipes.AsNoTracking()
            .Include(r => r.Ingredients.OrderBy(i => i.Position))

            .ThenInclude(i => i.Food)
            .OrderBy(r => r.Name)
            .ToListAsync(ct);
    }
    public Task<List<RoutinePlan>> ListPlansWithDaysAsync(CancellationToken ct)
    {
        return db.RoutinePlans.AsNoTracking()
            .Include(p => p.Days.OrderBy(d => d.Position))

            .ThenInclude(d => d.Exercises.OrderBy(e => e.Position))
            .OrderByDescending(p => p.IsActive)

            .ThenBy(p => p.Name)
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<List<BodyWeight>> ListWeightHistoryAsync(CancellationToken ct)
    {
        return db.BodyWeights.AsNoTracking().OrderByDescending(w => w.Day)
            .ToListAsync(ct);
    }
    public Task<List<LoadRecord>> ListSheetLoadsAsync(
        CancellationToken ct,
        Guid? routineId,
        DateOnly? through)
    {
        return db.SheetLoads.AsNoTracking()

            .Where(s => (!routineId.HasValue || s.RoutineId == routineId) && (!through.HasValue || s.Day <= through))

            .Select(s => new LoadRecord(s.Day, null,
                s.RoutineId, s.RoutineExerciseId, s.RoutineName, s.ExerciseName, s.LoadKg, s.LoadPlates,
                s.LoadNote, null, null, null, "sheet", null, s.Effort))
            .ToListAsync(ct);
    }
    public Task<List<Workout>> ListWorkoutLoadsAsync(
        CancellationToken ct,
        Guid? routineId,
        DateOnly? through)
    {
        return db.Workouts.AsNoTracking()

            .Where(w => (!routineId.HasValue || w.RoutineId == routineId) && (!through.HasValue || w.Day <= through))

            .Include(w => w.Exercises.OrderBy(e => e.Position))

            .ThenInclude(e => e.CompletedSets.OrderBy(s => s.Number))
            .AsSplitQuery()
            .ToListAsync(ct);
    }

}

