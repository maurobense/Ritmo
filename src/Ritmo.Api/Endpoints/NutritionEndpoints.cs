namespace Ritmo.Api.Endpoints;

internal static class NutritionEndpoints
{
    public static void MapNutrition(this RouteGroupBuilder api)
    {
        api.MapPost(
            "/foods",
            (FoodInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveFood(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/foods/{id:guid}",
            (Guid id, FoodInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveFood(id, input, ct).ToHttpResultAsync());
        api.MapDelete(
            "/foods/{id:guid}",
            (Guid id, NutritionUseCases useCase, CancellationToken ct) => useCase.DeleteFood(id, ct).ToHttpResultAsync());
        api.MapPost(
            "/recipes",
            (RecipeInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveRecipe(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/recipes/{id:guid}",
            (Guid id, RecipeInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveRecipe(id, input, ct).ToHttpResultAsync());
        api.MapPost(
            "/meals",
            (MealInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveMeal(null, input, ct).ToHttpResultAsync());
        api.MapPost(
            "/meals/batch",
            (List<MealInput> inputs, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveMeals(inputs, ct).ToHttpResultAsync());
        api.MapPut(
            "/meals/{id:guid}",
            (Guid id, MealInput input, NutritionUseCases useCase, CancellationToken ct) => useCase.SaveMeal(id, input, ct).ToHttpResultAsync());
        api.MapDelete(
            "/recipes/{id:guid}",
            (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<Recipe>(id, ct).ToHttpResultAsync());
        api.MapDelete(
            "/meals/{id:guid}",
            (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<MealEntry>(id, ct).ToHttpResultAsync());
        api.MapGet("/meal-plan/{day}", (DateOnly day, MealPlanningUseCases useCase, CancellationToken ct) => useCase.GetWeek(day, ct).ToHttpResultAsync());
        api.MapPost("/meal-plan", (MealPlanInput input, MealPlanningUseCases useCase, CancellationToken ct) => useCase.Save(null, input, ct).ToHttpResultAsync());
        api.MapPut("/meal-plan/{id:guid}", (Guid id, MealPlanInput input, MealPlanningUseCases useCase, CancellationToken ct) => useCase.Save(id, input, ct).ToHttpResultAsync());
        api.MapDelete("/meal-plan/{id:guid}", (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<MealPlanItem>(id, ct).ToHttpResultAsync());
    }
}

