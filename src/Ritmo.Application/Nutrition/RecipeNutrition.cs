namespace Ritmo.Application.Nutrition;

public static class RecipeNutrition
{
    public static Nutrients RecipePortion(Recipe recipe)
    {
        return recipe.Ingredients.Aggregate(Nutrients.Zero, (total, ingredient) => total + ingredient.Food.Nutrition.Scale(ingredient.Quantity / ingredient.Food.ReferenceAmount)).Scale(1 / recipe.Servings).Rounded(4);
    }
}

