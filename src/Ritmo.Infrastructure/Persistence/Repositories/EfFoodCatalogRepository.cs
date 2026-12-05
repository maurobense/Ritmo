using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfFoodCatalogRepository(RitmoDb db) : IFoodCatalogRepository
{
    public Task<List<string>> ListHiddenFoodKeysAsync(CancellationToken ct) => db.HiddenFoods.Select(f => f.FoodKey).ToListAsync(ct);

    public Task<List<Food>> ListVisibleFoodDefinitionsAsync(CancellationToken ct)
    {
        return db.Foods.AsNoTracking().Where(f => !f.IsArchived).ToListAsync(ct);
    }
}

