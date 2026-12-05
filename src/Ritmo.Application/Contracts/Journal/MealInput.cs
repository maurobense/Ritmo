namespace Ritmo.Application.Contracts;

public record MealInput(
    DateOnly Day,
    string MealType,
    decimal Quantity,
    string Source,
    Guid? SourceId,
    string? Name,
    decimal ReferenceAmount,
    string? Unit,
    Nutrients? Nutrition,
    Dictionary<Guid, decimal>? IngredientAmounts = null);

