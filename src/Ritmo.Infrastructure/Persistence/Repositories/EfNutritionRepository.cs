using Microsoft.EntityFrameworkCore;
namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfNutritionRepository(RitmoDb db) : INutritionRepository
{
    public Task<bool> CanEditFoodAsync(Guid? id, CancellationToken ct)
    {
        return db.Foods.AnyAsync(f => f.Id == id && f.UserId == db.CurrentUserId, ct);
    }
    public Task<List<Food>> ListUnarchivedFoodsAsync(CancellationToken ct) => db.Foods.AsNoTracking().Where(f => !f.IsArchived).ToListAsync(ct);

    public Task<int> RestoreFoodVisibilityAsync(CancellationToken ct, string visibilityKey)
    {
        return db.HiddenFoods.Where(f => f.FoodKey == visibilityKey).ExecuteDeleteAsync(ct);
    }
    public Task<Food?> FindOwnedFoodAsync(Guid? id, CancellationToken ct)
    {
        return db.Foods
            .FirstOrDefaultAsync(f => f.Id == id && f.UserId == db.CurrentUserId, ct);
    }
    public Task<bool> IsFoodUsedByAnyRecipeAsync(CancellationToken ct, Food food)
    {
        return db.Recipes.IgnoreQueryFilters().AnyAsync(r => r.Ingredients.Any(i => i.FoodId == food.Id), ct);
    }
    public Task<Food?> FindFoodAsync(Guid id, CancellationToken ct) => db.Foods.AsNoTracking().SingleOrDefaultAsync(f => f.Id == id, ct);

    public Task<int> HideFoodForUserAsync(
        CancellationToken ct,
        string key,
        Guid userId)
    {
        return db.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO [HiddenFoods] ([UserId],[FoodKey]) SELECT {userId},{key} WHERE NOT EXISTS (SELECT 1 FROM [HiddenFoods] WITH (UPDLOCK,HOLDLOCK) WHERE [UserId]={userId} AND [FoodKey]={key})", ct);
    }
    public Task<Dictionary<Guid, Food>> GetIngredientFoodsAsync(CancellationToken ct, Guid[] foodIds)
    {
        return db.Foods.Where(f => foodIds.Contains(f.Id))
            .ToDictionaryAsync(f => f.Id, ct);
    }
    public Task<Recipe?> FindOwnedRecipeAsync(Guid? id, CancellationToken ct) => db.Recipes.FirstOrDefaultAsync(r => r.Id == id, ct);

    public Task LoadRecipeIngredientsAsync(CancellationToken ct, Recipe recipe)
    {
        return db.Entry(recipe).Collection(r => r.Ingredients).LoadAsync(ct);
    }
    public Task<MealEntry?> FindMealAsync(Guid? id, CancellationToken ct) => db.Meals.FirstOrDefaultAsync(m => m.Id == id, ct);

    public Task<Food?> GetFoodSnapshotAsync(CancellationToken ct, Guid foodId)
    {
        return db.Foods.AsNoTracking()
            .FirstOrDefaultAsync(f => f.Id == foodId, ct);
    }
    public Task<Recipe?> GetRecipeSnapshotAsync(CancellationToken ct, Guid recipeId)
    {
        return db.Recipes.AsNoTracking()
            .Include(r => r.Ingredients.OrderBy(i => i.Position))
            .ThenInclude(i => i.Food)

            .FirstOrDefaultAsync(r => r.Id == recipeId, ct);
    }
    public Task<List<MealPlanItem>> ListMealPlanAsync(DateOnly start, DateOnly end, CancellationToken ct)
    {
        return db.Set<MealPlanItem>().AsNoTracking().Where(item => item.Day >= start && item.Day <= end)
            .OrderBy(item => item.Day).ThenBy(item => item.MealType)
            .Include(item => item.Recipe).ThenInclude(recipe => recipe.Ingredients.OrderBy(i => i.Position)).ThenInclude(i => i.Food)
            .AsSplitQuery().ToListAsync(ct);
    }
    public Task<MealPlanItem?> FindMealPlanItemAsync(Guid id, CancellationToken ct) =>
        db.Set<MealPlanItem>().SingleOrDefaultAsync(item => item.Id == id, ct);
    public Task<Recipe?> GetPlanningRecipeAsync(Guid id, CancellationToken ct) =>
        db.Recipes.Include(recipe => recipe.Ingredients).ThenInclude(i => i.Food).SingleOrDefaultAsync(recipe => recipe.Id == id, ct);

}

