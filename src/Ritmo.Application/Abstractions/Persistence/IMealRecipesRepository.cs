namespace Ritmo.Application.Abstractions.Persistence;

public interface IMealRecipesRepository
{
    Task<List<Recipe>> ListOwnedRecipesWithIngredientsAsync(CancellationToken ct);
    Task<List<Food>> ListFoodsAsync(CancellationToken ct);
}

