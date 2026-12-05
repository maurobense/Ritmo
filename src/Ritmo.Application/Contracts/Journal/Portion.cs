namespace Ritmo.Application.Contracts;

public record Portion(
    string Name,
    decimal ReferenceAmount,
    string Unit,
    Nutrients Nutrition,
    List<MealIngredient>? Ingredients = null);

