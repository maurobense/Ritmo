namespace Ritmo.Application.Nutrition;

public sealed class NutritionUseCases(IRitmoSession session)
{

    public async Task<UseCaseResult> SaveFood(
        Guid? id,
        FoodInput input,
        CancellationToken ct)
    {
        if (!IsName(input.Name) || !IsQuantity(input.ReferenceAmount) || !Units.Contains(input.Unit)

            || !IsNutrition(input.Nutrition))
            return Invalid("Completá el nombre, la porción de referencia y sus valores nutricionales.");

        if (id.HasValue && !await session.Nutrition.CanEditFoodAsync(id, ct))
            return UseCaseResult.Failure(FailureKind.Forbidden, "Solo quien agregó este alimento puede editarlo. Podés crear otra versión con sus valores.");
        if (!id.HasValue)
        {
            var key = SharedFoods.Key(input.Name, input.Unit, input.ReferenceAmount, input.Nutrition);
            var existing = (await session.Nutrition.ListUnarchivedFoodsAsync(ct)).FirstOrDefault(f => SharedFoods.Key(f) == key);
            if (existing is not null)
            {
                var visibilityKey = SharedFoods.VisibilityKey(existing);
                await session.Nutrition.RestoreFoodVisibilityAsync(ct, visibilityKey);
                return UseCaseResult.Ok(existing);
            }
        }
        var food = id.HasValue ? await session.Nutrition.FindOwnedFoodAsync(id, ct) : new Food
        {
            UserId = session.CurrentUserId,
            Name = input.Name.Trim(),
            Unit = input.Unit,
            Nutrition = input.Nutrition
        };
        if (food is null)
            return Missing();
        if (food.Unit != input.Unit && await session.Nutrition.IsFoodUsedByAnyRecipeAsync(ct, food))
            return UseCaseResult.Failure(FailureKind.Conflict, "Quitá el alimento de las recetas que lo usan antes de cambiar su unidad.");
        food.Name = input.Name.Trim();
        food.ReferenceAmount = input.ReferenceAmount;
        food.Unit = input.Unit;
        food.Nutrition = input.Nutrition;
        if (!id.HasValue)
            session.Add(food);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(food);
    }

    public async Task<UseCaseResult> DeleteFood(Guid id, CancellationToken ct)
    {
        var food = await session.Nutrition.FindFoodAsync(id, ct);
        if (food is null)
            return Missing();
        if (food.IsArchived)
            return UseCaseResult.NoContent();
        var key = SharedFoods.VisibilityKey(food);
        var userId = session.CurrentUserId;
        if (userId == Guid.Empty)
            return UseCaseResult.Failure(FailureKind.Unauthenticated, "Iniciá sesión.");
        await session.Nutrition.HideFoodForUserAsync(ct, key, userId);
        return UseCaseResult.NoContent();
    }

    public async Task<UseCaseResult> SaveRecipe(
        Guid? id,
        RecipeInput input,
        CancellationToken ct)
    {
        if (!IsName(input.Name) || !IsQuantity(input.Servings) || input.Ingredients is not { Count: > 0 and <= 50 }

            || input.Ingredients.Any(i => i is null || !IsQuantity(i.Quantity)))
            return Invalid("Agregá un nombre, las porciones que rinde y al menos un ingrediente con su cantidad.");

        var foodIds = input.Ingredients.Select(i => i.FoodId).Distinct().ToArray();
        var foods = await session.Nutrition.GetIngredientFoodsAsync(ct, foodIds);
        if (foods.Count != foodIds.Length)
            return Invalid("Uno de los ingredientes ya no está en la biblioteca.");

        var recipe = id.HasValue ? await session.Nutrition.FindOwnedRecipeAsync(id, ct)
        : new Recipe { UserId = session.CurrentUserId, Name = input.Name.Trim() };
        if (recipe is null)
            return Missing();
        if (id.HasValue)
            await session.Nutrition.LoadRecipeIngredientsAsync(ct, recipe);
        recipe.Name = input.Name.Trim();
        recipe.Servings = input.Servings;
        if (input.IsPublic.HasValue)
            recipe.IsPublic = input.IsPublic.Value;
        recipe.Ingredients = input.Ingredients
            .Select((i, position) => new Ingredient
            {
                FoodId = i.FoodId,
                Food = foods[i.FoodId],
                Position = position,
                Quantity = i.Quantity
            }).ToList();
        if (!id.HasValue)
            session.Add(recipe);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(new
        {
            recipe.Id
        });
    }

    public Task<UseCaseResult> SaveMeal(
        Guid? id,
        MealInput input,
        CancellationToken ct)
    {
        return Commit(StageMeal(id, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageMeal(
        Guid? id,
        MealInput input,
        CancellationToken ct)
    {
        if (input.Day == default || !MealTypes.Contains(input.MealType) || !IsQuantity(input.Quantity))
            return Invalid("Elegí una fecha, una comida y una cantidad mayor a cero.");

        var meal = id.HasValue ? await session.Nutrition.FindMealAsync(id, ct) : null;
        if (id.HasValue && meal is null)
            return Missing();

        // Each entry holds the nutrition used when it was registered, independent of the catalog.
        var source = await MealSource(input, meal, ct);
        if (source is null)
            return Invalid("Revisá el alimento, la receta y las cantidades de sus ingredientes.");

        meal = ApplyMeal(input, source, session.CurrentUserId, meal);
        if (!id.HasValue)
            session.Add(meal);
        return UseCaseResult.Ok(meal);
    }

    public async Task<UseCaseResult> SaveMeals(List<MealInput> inputs, CancellationToken ct)
    {
        if (inputs is not { Count: > 0 and <= 50 }
            || inputs.Any(i => i is null || i.Day == default ||
            !MealTypes.Contains(i.MealType) || !IsQuantity(i.Quantity)
                || i.Day != inputs[0].Day
                || i.MealType != inputs[0].MealType))
            return Invalid("Agregá entre 1 y 50 ítems de la misma comida, cada uno con su cantidad.");

        var meals = new List<MealEntry>(inputs.Count);
        foreach (var input in inputs)
        {
            var source = await MealSource(input, null, ct);
            if (source is null)
                return Invalid("Revisá el alimento, la receta y las cantidades de cada ítem.");
            meals.Add(ApplyMeal(input, source, session.CurrentUserId));
        }
        session.AddRange(meals);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(meals);
    }

    private static MealEntry ApplyMeal(
        MealInput input,
        Portion source,
        Guid userId,
        MealEntry? entry = null)
    {
        var meal = entry ?? new MealEntry { UserId = userId, Name = source.Name, MealType = input.MealType, Unit = source.Unit, Nutrition = source.Nutrition };
        meal.Day = input.Day;
        meal.MealType = input.MealType;
        meal.Name = source.Name;
        meal.Quantity = input.Quantity;
        meal.ReferenceAmount = source.ReferenceAmount;
        meal.Unit = source.Unit;
        meal.Nutrition = source.Nutrition;
        if (source.Ingredients is not null)
            meal.Ingredients = source.Ingredients;
        else if (input.Source != "original")
            meal.Ingredients.Clear();
        return meal;
    }

    private async Task<Portion?> MealSource(
        MealInput input,
        MealEntry? entry,
        CancellationToken ct)
    {
        if (input.Source == "original" && entry is not null)
        {
            if (input.IngredientAmounts is null)
                return new(entry.Name, entry.ReferenceAmount, entry.Unit, entry.Nutrition);
            return RecipeMealPortion(entry.Name, entry.Ingredients.OrderBy(i => i.Position), input.IngredientAmounts);
        }
        if (input.IngredientAmounts is not null && input.Source != "recipe")
            return null;
        if (input.Source == "manual" && IsName(input.Name) && IsQuantity(input.ReferenceAmount)

            && input.Unit is not null
            && Units.Contains(input.Unit)
            && IsNutrition(input.Nutrition))
            return new(input.Name.Trim(), input.ReferenceAmount, input.Unit!, input.Nutrition);
        if (input.Source == "food" && input.SourceId is Guid foodId)
        {
            var food = await session.Nutrition.GetFoodSnapshotAsync(ct, foodId);
            return food is null ? null : new(food.Name, food.ReferenceAmount, food.Unit, food.Nutrition);
        }
        if (input.Source == "recipe" && input.SourceId is Guid recipeId)
        {
            var recipe = await session.Nutrition.GetRecipeSnapshotAsync(ct, recipeId);
            if (recipe is null)
                return null;
            var ingredients = recipe.Ingredients
                .Select(i => new MealIngredient
                {
                    Id = i.Id,
                    Position = i.Position,
                    Name = i.Food.Name,
                    Unit = i.Food.Unit,
                    ReferenceAmount = i.Food.ReferenceAmount,
                    Quantity = Math.Round(i.Quantity / recipe.Servings, 4),
                    Nutrition = i.Food.Nutrition
                });
            return RecipeMealPortion(recipe.Name, ingredients, input.IngredientAmounts,
                input.IngredientAmounts is null ? RecipePortion(recipe) : null);
        }
        return null;
    }

    private static Portion? RecipeMealPortion(
        string name,
        IEnumerable<MealIngredient> ingredients,
        Dictionary<Guid, decimal>? amounts,
        Nutrients? defaultNutrition = null)
    {
        var original = ingredients.ToList();
        if (amounts is not null
            && (amounts.Count != original.Count || !amounts.Values.Any(q => q > 0)

            || amounts.Values.Any(q => q is < 0 or > 1000000 || Math.Round(q, 4) != q)

            || original.Any(i => !amounts.ContainsKey(i.Id))))
            return null;

        var snapshot = original
            .Select(i => new MealIngredient
            {
                Position = i.Position,
                Name = i.Name,
                Unit = i.Unit,
                ReferenceAmount = i.ReferenceAmount,
                Quantity = amounts is null ? i.Quantity : amounts[i.Id],
                Nutrition = i.Nutrition with { }
            }).ToList();
        var nutrition = defaultNutrition ?? snapshot.Aggregate(Nutrients.Zero, (sum, i) =>
            sum + i.Nutrition.Scale(i.Quantity / i.ReferenceAmount)).Rounded(4);
        return new(name, 1, "porción", nutrition, snapshot);
    }

}

