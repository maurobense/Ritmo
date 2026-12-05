namespace Ritmo.Application.Social.Contracts;

public sealed record RecipeSnapshot(
    Guid SourceRecipeId,
    string Name,
    decimal Servings,
    string Author,
    List<SharedIngredient> Ingredients);

