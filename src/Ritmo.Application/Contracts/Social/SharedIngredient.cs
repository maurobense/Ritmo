namespace Ritmo.Application.Social.Contracts;

public sealed record SharedIngredient(
    string Name,
    string Unit,
    decimal ReferenceAmount,
    decimal Quantity,
    Nutrients Nutrition);

