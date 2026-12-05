namespace Ritmo.Application.Abstractions.Persistence;

public interface IConnectRepository
{
    Task<BodyWeight?> GetLatestWeightAsync(CancellationToken ct, DateOnly today);
    Task<PersonalProfile?> GetProfileAsync(CancellationToken ct);
    Task<Goal?> GetEffectiveGoalAsync(CancellationToken ct, DateOnly today);
    Task<List<RoutinePlan>> ListExportPlansAsync(CancellationToken ct);
    Task<List<Recipe>> ListExportRecipesAsync(CancellationToken ct);
    Task<List<RoutinePlan>> ListPlansForImportAsync(CancellationToken ct);
    Task<Workout?> FindWorkoutForLoadAsync(
        Routine day,
        Exercise exercise,
        ConnectLoadPoint point,
        CancellationToken ct);
    Task<SheetLoad?> FindSheetLoadAsync(
        Routine day,
        Exercise exercise,
        ConnectLoadPoint point,
        CancellationToken ct);
    Task<Routine?> FindRoutineByIdAsync(Guid? id, CancellationToken ct);
    Task<List<RoutinePlan>> ListPlanNamesAsync(CancellationToken ct);
    Task<List<Routine>> ListRoutineDaysAsync(CancellationToken ct, Guid? resolvedPlanId);
    Task<Food?> FindFoodByIdAsync(Guid? id, CancellationToken ct);
    Task<Food> GetTrackedFoodAsync(CancellationToken ct, Food food);
    Task<bool> FoodIdExistsAsync(CancellationToken ct, Guid foodId);
    Task<bool> IsFoodUsedByAnyRecipeAsync(CancellationToken ct, Food food);
    Task<List<Recipe>> ListRecipesForImportAsync(CancellationToken ct);
    Task<List<Recipe>> ListRecipeNamesAsync(CancellationToken ct);
    ValueTask<PersonalProfile?> FindProfileForUpdateAsync(CancellationToken ct);
    Task<Goal?> FindGoalForImportAsync(ConnectRecord record, CancellationToken ct);
    Task<int> DeleteExpiredPreviewsAsync(CancellationToken ct, DateTimeOffset now);
    Task<List<ConnectBatch>> ListImportHistoryAsync(CancellationToken ct);
    Task<ConnectBatch?> FindPreviewAsync(Guid id, CancellationToken ct);
    Task<int> AcquireAccountLockAsync(CancellationToken ct);
    Task<bool> ReceiptExistsAsync(string fingerprint, CancellationToken ct);
    Task<int> DeleteReceiptAsync(string fingerprint, CancellationToken ct);
    Task<List<MealEntry>> FindPotentialDuplicateMealsAsync(
        DateOnly day,
        CancellationToken ct,
        MealEntry meal);
    Task<List<Workout>> FindPotentialDuplicateWorkoutsAsync(
        DateOnly day,
        CancellationToken ct,
        Workout workout);
    Task<DailySteps?> FindPreviousStepsAsync(DateOnly day, CancellationToken ct);
    Task<BodyWeight?> FindPreviousWeightAsync(DateOnly day, CancellationToken ct);
    Task<WellnessEntry?> FindPreviousWellnessAsync(DateOnly day, CancellationToken ct);
}

