using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Ritmo.Application.Nutrition;

public sealed record MealRecipeResult(
    Guid Id,
    string Name,
    bool Created);


// Save the recorded nutrition exactly; missing ingredient quantities are never inferred from a meal's name.
public sealed class MealRecipeLibrary(IRitmoSession session)
{
    private List<Recipe>? recipes;
    private List<Food>? foods;
    private static string Normal(string text)
    {
        return string.Join(' ', text.Trim().ToLowerInvariant().Split(' ', StringSplitOptions.RemoveEmptyEntries));
    }
    private static string Number(decimal value) => value.ToString("G29", CultureInfo.InvariantCulture);
    private static string NutritionKey(Nutrients n) => string.Join('/', new[] { n.Calories, n.Protein, n.Carbs, n.Fat }.Select(Number));
    private Guid Id(string key) => new(SHA256.HashData(Encoding.UTF8.GetBytes(session.CurrentUserId + "/meal-recipe/" + key)).AsSpan(0, 16));
    private static Nutrients Portion(Recipe recipe)
    {
        return recipe.Ingredients.Aggregate(Nutrients.Zero,
            (sum, i) => sum + i.Food.Nutrition.Scale(i.Quantity / i.Food.ReferenceAmount)).Scale(1 / recipe.Servings).Rounded();
    }
    public async Task<MealRecipeResult> Ensure(MealEntry meal, CancellationToken ct = default)
    {
        if (meal.UserId != session.CurrentUserId || session.CurrentUserId == Guid.Empty)
            throw new InvalidOperationException("Meal owner mismatch.");
        recipes ??= await session.MealRecipes.ListOwnedRecipesWithIngredientsAsync(ct);
        foods ??= await session.MealRecipes.ListFoodsAsync(ct);
        var components = meal.Ingredients.Count == 0
        ? new[] { new MealIngredient { Name = meal.Name, Unit = meal.Unit, ReferenceAmount = meal.ReferenceAmount, Quantity = meal.Quantity, Nutrition = meal.Nutrition with { } } }
        : meal.Ingredients.OrderBy(i => i.Position)
            .Select(i => new MealIngredient
            {
                Name = i.Name,
                Unit = i.Unit,
                ReferenceAmount = i.ReferenceAmount,
                Quantity = Math.Round(i.Quantity * meal.Quantity / meal.ReferenceAmount, 4),
                Nutrition = i.Nutrition with { }
            }).ToArray();
        var key = Normal(meal.Name) + "|" + string.Join('|', components
                .Select(i => Normal(i.Name) + "/" + i.Unit + "/" + Number(i.ReferenceAmount) + "/" + Number(i.Quantity) + "/" + NutritionKey(i.Nutrition)));
        var recipeId = Id("recipe/" + key);
        var existing = recipes.FirstOrDefault(r => r.Id == recipeId) ?? recipes.FirstOrDefault(r =>
            Normal(r.Name) == Normal(meal.Name) && Portion(r) == meal.Total);
        if (existing is not null)
            return new(existing.Id, existing.Name, false);
        var name = meal.Name.Trim();
        for (var version = 2; recipes.Any(r => Normal(r.Name) == Normal(name)); version++)
        {
            var suffix = " (versión " + version + ")";
            name = meal.Name[..Math.Min(meal.Name.Length, 120 - suffix.Length)].TrimEnd() + suffix;
        }
        var recipe = new Recipe { Id = recipeId, UserId = session.CurrentUserId, Name = name, Servings = 1, IsPublic = false };
        foreach (var part in components)
        {
            var food = foods.FirstOrDefault(f => Normal(f.Name) == Normal(part.Name) && f.Unit == part.Unit && f.ReferenceAmount == part.ReferenceAmount
                    && f.Nutrition == part.Nutrition);
            if (food is null)
            {
                var foodId = Id("food/" + Normal(part.Name) + "/" + part.Unit + "/" + Number(part.ReferenceAmount) + "/" + NutritionKey(part.Nutrition));
                if (foods.Any(f => f.Id == foodId))
                    foodId = Guid.NewGuid();
                food = new Food { Id = foodId, UserId = session.CurrentUserId, Name = part.Name, Unit = part.Unit, ReferenceAmount = part.ReferenceAmount, Nutrition = part.Nutrition with { } };
                session.Add(food);
                foods.Add(food);
            }
            recipe.Ingredients.Add(new Ingredient { FoodId = food.Id, Food = food, Quantity = part.Quantity, Position = recipe.Ingredients.Count });
        }
        session.Add(recipe);
        recipes.Add(recipe);
        return new(recipe.Id, recipe.Name, true);
    }
}

