namespace Ritmo.Application.Contracts;

public record FoodInput(
    string Name,
    decimal ReferenceAmount,
    string Unit,
    Nutrients Nutrition);

