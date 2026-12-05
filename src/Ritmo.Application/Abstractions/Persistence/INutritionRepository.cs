namespace Ritmo.Application.Abstractions.Persistence;

public interface INutritionRepository
{
    Task<bool> CanEditFoodAsync(Guid? id, CancellationToken ct);
    Task<List<Food>> ListUnarchivedFoodsAsync(CancellationToken ct);
    Task<int> RestoreFoodVisibilityAsync(CancellationToken ct, string visibilityKey);
    Task<Food?> FindOwnedFoodAsync(Guid? id, CancellationToken ct);
    Task<bool> IsFoodUsedByAnyRecipeAsync(CancellationToken ct, Food food);
    Task<Food?> FindFoodAsync(Guid id, CancellationToken ct);
    Task<int> HideFoodForUserAsync(
        CancellationToken ct,
        string key,
        Guid userId);
    Task<Dictionary<Guid, Food>> GetIngredientFoodsAsync(CancellationToken ct, Guid[] foodIds);
    Task<Recipe?> FindOwnedRecipeAsync(Guid? id, CancellationToken ct);
    Task LoadRecipeIngredientsAsync(CancellationToken ct, Recipe recipe);
    Task<MealEntry?> FindMealAsync(Guid? id, CancellationToken ct);
    Task<Food?> GetFoodSnapshotAsync(CancellationToken ct, Guid foodId);
    Task<Recipe?> GetRecipeSnapshotAsync(CancellationToken ct, Guid recipeId);
    Task<List<MealPlanItem>> ListMealPlanAsync(DateOnly start, DateOnly end, CancellationToken ct);
    Task<MealPlanItem?> FindMealPlanItemAsync(Guid id, CancellationToken ct);
    Task<Recipe?> GetPlanningRecipeAsync(Guid id, CancellationToken ct);
}

