namespace Ritmo.Application.Contracts;

public sealed record MealPlanInput(DateOnly Day, string MealType, Guid RecipeId, decimal Servings);
