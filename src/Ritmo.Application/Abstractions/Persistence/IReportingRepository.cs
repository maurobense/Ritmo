namespace Ritmo.Application.Abstractions.Persistence;

public interface IReportingRepository
{
    Task<Goal?> GetEffectiveGoalAsync(DateOnly day, CancellationToken ct);
    Task<List<MealEntry>> ListMealsOnDateAsync(DateOnly day, CancellationToken ct);
    Task<List<Workout>> ListWorkoutsOnDateAsync(DateOnly day, CancellationToken ct);
    Task<DailySteps?> FindStepsOnDateAsync(DateOnly day, CancellationToken ct);
    Task<WellnessEntry?> FindWellnessOnDateAsync(DateOnly day, CancellationToken ct);
    Task<BodyWeight?> GetLatestWeightAsync(DateOnly day, CancellationToken ct);
    Task<PersonalProfile?> FindProfileAsync(CancellationToken ct);
    Task<List<Goal>> ListGoalsThroughDateAsync(DateOnly through, CancellationToken ct);
    Task<List<BodyWeight>> ListWeightsThroughDateAsync(DateOnly through, CancellationToken ct);
    Task<List<BalanceMealRow>> ListMealTotalsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start);
    Task<List<BalanceWorkoutRow>> ListWorkoutTotalsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start);
    Task<Dictionary<DateOnly, DailySteps>> GetStepsInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start);
    Task<Dictionary<DateOnly, WellnessEntry>> GetWellnessInPeriodAsync(
        DateOnly through,
        CancellationToken ct,
        DateOnly start);
    Task<List<Recipe>> ListRecipesWithIngredientsAsync(CancellationToken ct);
    Task<List<RoutinePlan>> ListPlansWithDaysAsync(CancellationToken ct);
    Task<List<BodyWeight>> ListWeightHistoryAsync(CancellationToken ct);
    Task<List<LoadRecord>> ListSheetLoadsAsync(
        CancellationToken ct,
        Guid? routineId,
        DateOnly? through);
    Task<List<Workout>> ListWorkoutLoadsAsync(
        CancellationToken ct,
        Guid? routineId,
        DateOnly? through);
}

