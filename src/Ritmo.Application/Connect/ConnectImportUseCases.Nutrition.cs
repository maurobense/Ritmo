using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private async Task<Food?> ExistingFoodByName(string? name, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(name))
            return null;
        var key = MatchName(name);
        // Match the complete normalized name, never a fuzzy nutrition suggestion.
        // Include personally hidden definitions to prevent recreating shared foods.
        var visible = (await SharedFoods.List(session, ct)).Where(f => MatchName(f.Name) == key).OrderBy(f => f.Id).FirstOrDefault();
        return visible ?? (await session.Nutrition.ListUnarchivedFoodsAsync(ct))
            .Where(f => MatchName(f.Name) == key).OrderBy(f => f.Id).FirstOrDefault();
    }
    private static object FoodShape(Food food)
    {
        return new
        {
            food.Id,
            food.Name,
            food.Unit,
            food.ReferenceAmount,
            food.Nutrition
        }
        ;
    }
    private async Task<Food> FindFood(
        Guid? id,
        string? name,
        CancellationToken ct)
    {
        if (!id.HasValue)
        {
            id = (await ExistingFoodByName(name, ct))?.Id;
        }
        return await session.Connect.FindFoodByIdAsync(id, ct) ?? throw new ApplicationProblem("No se encontró el alimento. Incluí su creación en el lote con su información nutricional.");
    }

    private async Task<Staged> ImportFood(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<ConnectFoodInput>(record.Data);
        if (!input.Id.HasValue && await ExistingFoodByName(input.Name, ct) is Food known)
        {
            var suppliedUnit = Unit(input.Unit);
            if (suppliedUnit is not null && suppliedUnit != known.Unit)
                throw new ApplicationProblem("«" + known.Name + "» ya existe en " + known.Unit + ". Usá esa unidad y sus cantidades en los registros que lo utilizan. No se creó otro alimento.");
            var shape = FoodShape(known);
            var reused = Imported(index, record, shape, shape, shape, known.Id, "");
            return reused with
            {
                Row = reused.Row with
                {
                    Detail = "Ya existe «" + known.Name + "». Se usa el alimento guardado con sus valores actuales; no se crea ni se modifica otro."
                }
            };
        }
        if (!record.Data.TryGetProperty("nutrition", out var numbers) || numbers.ValueKind != JsonValueKind.Object
            || !new[]
        {
            "calories",
            "protein",
            "carbs",
            "fat"
        }.All(name => numbers.TryGetProperty(name, out _)))
            throw new ApplicationProblem("Indicá calorías, proteína, carbohidratos y grasas por la porción de referencia.");
        var unit = Unit(input.Unit);
        if (!IsName(input.Name) || unit is not ("g" or "ml" or "unidad" or "porción")
            || !IsQuantity(input.ReferenceAmount)
            || !IsNutrition(input.Nutrition))
            throw new ApplicationProblem("Completá nombre, unidad, porción de referencia, calorías y macros del alimento.");
        Food? food;
        if (input.Id.HasValue)
            food = await FindFood(input.Id, null, ct);
        else
            food = null;

        if (food is not null)
            food = await session.Connect.GetTrackedFoodAsync(ct, food);
        var before = food is null ? null : (object)JsonSerializer.SerializeToElement(FoodShape(food), Json);
        if (food is null)
        {
            var seed = "food/" + SharedFoods.Key(input.Name, unit, input.ReferenceAmount, input.Nutrition);
            var foodId = ImportId(seed);
            for (var generation = 1; await session.Connect.FoodIdExistsAsync(ct, foodId); generation++)
                foodId = ImportId(seed + "/" + generation);
            food = new Food
            {
                Id = foodId,
                UserId = session.CurrentUserId,
                Name = input.Name.Trim(),
                Unit = unit,
                ReferenceAmount = input.ReferenceAmount,
                Nutrition = input.Nutrition
            };
            session.Add(food);
        }
        else if (record.ReplaceExisting)
        {
            if (food.UserId != session.CurrentUserId)
                throw new ApplicationProblem("Solo quien agregó el alimento puede editarlo. Incluí otro alimento para guardar una versión distinta.", FailureKind.Forbidden);
            if (food.Unit != unit && await session.Connect.IsFoodUsedByAnyRecipeAsync(ct, food))
                throw new ApplicationProblem("El alimento está en recetas. Conservá su unidad para actualizar sus valores.");
            food.Name = input.Name.Trim();
            food.Unit = unit;
            food.ReferenceAmount = input.ReferenceAmount;
            food.Nutrition = input.Nutrition;
        }

        var after = FoodShape(food);
        return Imported(index, record, before, after, after, food.Id, before is null ? "Se agregará a tu biblioteca de alimentos." : "Se actualizará el alimento. Las comidas registradas conservan sus valores históricos.");
    }

    private static object RecipeShape(Recipe recipe)
    {
        return new
        {
            recipe.Id,
            recipe.Name,
            recipe.Servings,
            recipe.IsPublic,
            ingredients = recipe.Ingredients.OrderBy(i => i.Position)
            .Select(i => new { i.Id, i.FoodId, name = i.Food.Name, i.Quantity, i.Food.Unit }).ToArray(),
            nutrition = RecipePortion(recipe)
        }
        ;
    }
    private async Task<Staged> ImportRecipe(
        int index,
        ConnectRecord record,
        CancellationToken ct)
    {
        var input = Parse<ConnectRecipeInput>(record.Data);
        if (!IsName(input.Name) || input.Ingredients is not { Count: > 0 and <= 50 } || input.Servings is <= 0 or > 10000)
            throw new ApplicationProblem("Indicá el nombre de la receta, sus porciones e ingredientes con sus cantidades.");
        var all = await session.Connect.ListRecipesForImportAsync(ct);
        var recipe = input.Id.HasValue ? all.SingleOrDefault(r => r.Id == input.Id) : Unique(all.Where(r => MatchName(r.Name) == MatchName(input.Name)), "una receta");
        if (input.Id.HasValue && recipe is null)
            throw new ApplicationProblem("La receta elegida no está disponible.");
        var before = recipe is null ? null : (object)JsonSerializer.SerializeToElement(RecipeShape(recipe), Json);
        if (recipe is null)
        {
            if (!input.Servings.HasValue)
                throw new ApplicationProblem("Indicá cuántas porciones rinde la receta nueva.");
            recipe = new Recipe
            {
                Id = ImportId("recipe/" + MatchName(input.Name)),
                UserId = session.CurrentUserId,
                Name = input.Name.Trim(),
                Servings = input.Servings.Value,
                IsPublic = input.IsPublic ?? false
            };
            session.Add(recipe);
        }
        else if (record.ReplaceExisting)
        {
            recipe.Name = input.Name.Trim();
            recipe.Servings = input.Servings ?? recipe.Servings;
            recipe.IsPublic = input.IsPublic ?? recipe.IsPublic;
        }
        else if ((input.Servings.HasValue && recipe.Servings != input.Servings)
            || (input.IsPublic.HasValue && input.IsPublic != recipe.IsPublic))
            throw new ApplicationProblem("La receta tiene otras porciones o visibilidad. Marcá actualizar para revisar ese cambio.");
        var seen = new HashSet<Guid>();
        var changes = new List<ConnectImportChange>();
        foreach (var ingredient in input.Ingredients)
        {
            if (ingredient is null || !IsQuantity(ingredient.Quantity))
                throw new ApplicationProblem("Revisá las cantidades de los ingredientes.");
            var food = await FindFood(ingredient.FoodId, ingredient.FoodName, ct);
            if (!seen.Add(food.Id))
                throw new ApplicationProblem("Un ingrediente aparece repetido. Sumá su cantidad en una sola línea.");
            var existing = Unique(recipe.Ingredients.Where(i => i.FoodId == food.Id), "un ingrediente");
            if (existing is null)
            {
                recipe.Ingredients.Add(new Ingredient { Id = ImportId("ingredient/" + recipe.Id + "/" + food.Id), FoodId = food.Id, Food = food, Quantity = ingredient.Quantity, Position = recipe.Ingredients.Count == 0 ? 0 : recipe.Ingredients.Max(i => i.Position) + 1 });
                changes.Add(new("add", food.Name, null, ingredient.Quantity + " " + food.Unit));
            }
            else if (record.ReplaceExisting && existing.Quantity != ingredient.Quantity)
            {
                changes.Add(new("update", food.Name, existing.Quantity + " " + food.Unit, ingredient.Quantity + " " + food.Unit));
                existing.Quantity = ingredient.Quantity;
            }
        }

        var after = RecipeShape(recipe);
        return Imported(index, record, before, after, new
        {
            recipe.Id,
            recipe.Name,
            recipe.Servings,
            recipe.IsPublic,
            ingredients = JsonSerializer.SerializeToElement(after, Json).GetProperty("ingredients"),
            nutrition = RecipePortion(recipe),
            changes
        }, recipe.Id, "Se completará la receta en tu biblioteca. Los ingredientes omitidos se conservan.");
    }

    private async Task<MealInput> ResolveMeal(
        JsonElement data,
        DateOnly date,
        CancellationToken ct)
    {
        var input = Parse<ConnectMealInput>(data);
        var source = Clean(input.Source) ?? "";
        var id = input.SourceId;
        if (source == "food" && !id.HasValue)
            id = (await FindFood(null, input.SourceName ?? input.Name, ct)).Id;
        if (source == "recipe" && !id.HasValue)
            id = Unique((await session.Connect.ListRecipeNamesAsync(ct))
                    .Where(r => MatchName(r.Name) == MatchName(input.SourceName ?? input.Name)), "una receta")?.Id ?? throw new ApplicationProblem("No se encontró la receta. Podés incluirla en este mismo lote.");
        return new(date, input.MealType, input.Quantity, source, id, input.Name, input.ReferenceAmount, input.Unit, input.Nutrition, input.IngredientAmounts);
    }
}

