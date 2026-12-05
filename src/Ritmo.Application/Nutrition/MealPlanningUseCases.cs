namespace Ritmo.Application.Nutrition;

public sealed class MealPlanningUseCases(IRitmoSession session)
{
    private static readonly HashSet<string> Types = ["breakfast", "lunch", "snack", "dinner"];
    private static DateOnly Monday(DateOnly day) => day.AddDays(-(((int)day.DayOfWeek + 6) % 7));

    public async Task<UseCaseResult> GetWeek(DateOnly day, CancellationToken ct)
    {
        var start = Monday(day);
        var items = await session.Nutrition.ListMealPlanAsync(start, start.AddDays(6), ct);
        var shopping = items.SelectMany(item => item.Recipe.Ingredients.Select(ingredient => new
        {
            ingredient.FoodId,
            ingredient.Food.Name,
            ingredient.Food.Unit,
            quantity = ingredient.Quantity / item.Recipe.Servings * item.Servings
        }))
            .GroupBy(row => new { row.FoodId, row.Name, row.Unit })
            .Select(group => new { group.Key.FoodId, group.Key.Name, group.Key.Unit, quantity = decimal.Round(group.Sum(row => row.quantity), 2) })
            .OrderBy(row => row.Name).ToArray();
        return UseCaseResult.Ok(new
        {
            start,
            end = start.AddDays(6),
            items = items.Select(item => new
            {
                item.Id,
                item.Day,
                item.MealType,
                item.RecipeId,
                item.Recipe.Name,
                item.Servings,
                nutrition = RecipeNutrition.RecipePortion(item.Recipe).Scale(item.Servings).Rounded()
            }),
            shopping
        });
    }

    public async Task<UseCaseResult> Save(Guid? id, MealPlanInput input, CancellationToken ct)
    {
        if (!Types.Contains(input.MealType) || input.Servings is <= 0 or > 100)
            return UseCaseResult.Failure(FailureKind.Validation, "Elegí el momento del día y una cantidad de porciones válida.");
        var recipe = await session.Nutrition.GetPlanningRecipeAsync(input.RecipeId, ct);
        if (recipe is null)
            return UseCaseResult.Failure(FailureKind.Validation, "La receta no está disponible en tu biblioteca.");
        var item = id.HasValue ? await session.Nutrition.FindMealPlanItemAsync(id.Value, ct) : null;
        if (id.HasValue && item is null)
            return UseCaseResult.Failure(FailureKind.NotFound, "Ese plato ya no está en el plan.");
        item ??= new MealPlanItem { UserId = session.CurrentUserId, MealType = input.MealType };
        item.Day = input.Day;
        item.MealType = input.MealType;
        item.RecipeId = recipe.Id;
        item.Recipe = recipe;
        item.Servings = decimal.Round(input.Servings, 2, MidpointRounding.AwayFromZero);
        if (!id.HasValue)
            session.Add(item);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(new
        {
            item.Id
        });
    }

    public Task<UseCaseResult> Delete(Guid id, CancellationToken ct) =>
        UseCaseExecution.Delete<MealPlanItem>(session, id, ct);
}
