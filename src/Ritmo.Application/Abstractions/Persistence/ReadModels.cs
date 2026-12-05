namespace Ritmo.Application.Abstractions.Persistence;

public sealed record RoutineSummary(
    Guid Id,
    string Name,
    bool IsActive);

public sealed record BalanceMealRow(
    DateOnly Day,
    Nutrients Nutrition,
    decimal Quantity,
    decimal ReferenceAmount);

public sealed record BalanceWorkoutRow(
    DateOnly Day,
    int Calories,
    string? CardioActivity,
    decimal Minutes);

public sealed record RecipeCopyReference(
    Guid Id,
    Guid? SourceRecipeId,
    string? SourceSignature);

public sealed record AccountName(Guid Id, string Username);

public sealed record SharedRecipeActivity(
    Guid Id,
    Guid SenderId,
    DateTimeOffset CreatedAt);

