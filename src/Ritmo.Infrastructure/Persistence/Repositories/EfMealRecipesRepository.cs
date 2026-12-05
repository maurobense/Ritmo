using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfMealRecipesRepository(RitmoDb db) : IMealRecipesRepository
{
    public Task<List<Recipe>> ListOwnedRecipesWithIngredientsAsync(CancellationToken ct)
    {
        return db.Recipes.Include(r => r.Ingredients).ThenInclude(i => i.Food)
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<List<Food>> ListFoodsAsync(CancellationToken ct) => db.Foods.ToListAsync(ct);
}

