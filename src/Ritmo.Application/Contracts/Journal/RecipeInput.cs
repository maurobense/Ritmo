namespace Ritmo.Application.Contracts;

public record RecipeInput(
    string Name,
    decimal Servings,
    List<IngredientInput> Ingredients,
    bool? IsPublic = null);

