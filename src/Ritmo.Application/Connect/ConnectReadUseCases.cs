namespace Ritmo.Application.Connect;

public sealed class ConnectReadUseCases(
    IRitmoSession session,
    ConnectImportUseCases records,
    ReportingQueries reporting)
{
    public async Task<object> Profile(CancellationToken ct)
    {
        var today = records.Today;
        var goal = await session.ConnectRead.GetEffectiveGoalAsync(ct, today);
        var weight = await session.ConnectRead.GetLatestWeightAsync(ct, today);
        var heightCm = await session.ConnectRead.GetHeightAsync(ct);
        return new
        {
            today,
            timeZone = records.TimeZone,
            weight,
            heightCm,
            goal,
            units = new
            {
                loads = new[] { "kg", "placas" },
                food = new[] { "g", "ml", "unidad", "porción" }
            },
            effort = new[] { "light", "moderate", "hard" },
            cardioActivities = Energy.CardioActivities.Keys,
            borg = "0–10, hasta un decimal"
        };
    }
    public async Task<object> Routines(int offset, CancellationToken ct)
    {
        var plans = await session.ConnectRead.ListRoutinePageAsync(offset, ct);
        return new
        {
            plans = plans
            .Select(p => new
            {
                p.Id,
                p.Name,
                p.IsActive,
                p.Objective,
                days = p.Days.Select(d => new { d.Id, d.Name, d.Weekday })
            })
        };
    }
    public async Task<object> Exercises(
        Guid routineDayId,
        DateOnly? through,
        CancellationToken ct)
    {
        var day = await session.ConnectRead.GetRoutineDayAsync(routineDayId, ct);
        if (day is null)
            throw new ApplicationProblem("Ese día de rutina no está disponible.", FailureKind.NotFound);
        var history = await reporting.LoadHistory(ct, routineDayId, through);
        return new
        {
            routineDayId,
            day.Name,
            exercises = day.Exercises
            .Select(exercise => new
            {
                exercise.Id,
                exercise.Name,
                exercise.Sets,
                exercise.Reps,
                exercise.RepsMax,
                exercise.Measurement,
                exercise.DurationSeconds,
                exercise.RestSeconds,
                exercise.DistanceMeters,
                exercise.LoadNote,
                exercise.SupersetGroup,
                previous = history.FirstOrDefault(row => row.RoutineExerciseId == exercise.Id)
            })
        };
    }
    public async Task<object> Foods(
        string? query,
        int offset,
        CancellationToken ct)
    {
        var term = (query ?? "").Trim();
        if (term.Length > 120)
            throw new ApplicationProblem("La búsqueda admite hasta 120 caracteres.");
        var skip = Math.Max(0, offset);
        var foods = (await SharedFoods.List(session, ct))
            .Where(f => f.Name.Contains(term, StringComparison.OrdinalIgnoreCase))
            .Skip(skip)
            .Take(20).ToList();
        var recipes = await session.ConnectRead.SearchRecipesAsync(ct, term, skip);
        return new
        {
            foods,
            recipes = recipes
            .Select(recipe => new
            {
                recipe.Id,
                recipe.Name,
                nutritionPerServing = RecipeNutrition.RecipePortion(recipe),
                ingredientsPerServing = recipe.Ingredients
                .Select(i => new { i.Id, i.Food.Name, i.Food.Unit, quantity = i.Quantity / recipe.Servings })
            })
        };
    }

    public Task<List<RoutineSummary>> RoutineSummaries(CancellationToken ct) => session.ConnectRead.ListRoutineSummariesAsync(ct);
}

