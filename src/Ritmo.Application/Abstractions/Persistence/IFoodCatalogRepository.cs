namespace Ritmo.Application.Abstractions.Persistence;

public interface IFoodCatalogRepository
{
    Task<List<string>> ListHiddenFoodKeysAsync(CancellationToken ct);
    Task<List<Food>> ListVisibleFoodDefinitionsAsync(CancellationToken ct);
}

