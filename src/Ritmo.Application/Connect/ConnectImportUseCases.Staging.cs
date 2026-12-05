using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private async Task<Staged> Stage(
        int index,
        ConnectRecord? input,
        CancellationToken cancellationToken)
    {
        var ct = cancellationToken;
        var rawKind = input?.Kind ?? "";
        var kind = rawKind is "meal" or "training" or "cardio" or "steps" or "weight" or "wellness" or "routine" or "load" or "food" or "recipe" or "profile" or "goal" ? rawKind : "";
        var day = input?.Day ?? default;
        var note = input?.EstimateNote?.Trim();
        Staged Invalid(string detail) => new(new(index, kind, day, "invalid", detail, null, input?.Estimated == true, null));
        if (input is null || kind.Length == 0 || (!CatalogKind(kind) && (day == default || day > Today))
            || input.Data.ValueKind != JsonValueKind.Object)
            return Invalid("Indicá un tipo válido, una fecha YYYY-MM-DD hasta hoy y los datos del registro.");
        if ((input.Estimated && string.IsNullOrWhiteSpace(note)) || note?.Length > 300)
            return Invalid("Las estimaciones necesitan una nota de hasta 300 caracteres.");
        if (input.ReplaceExisting && Receipted(kind))
            return Invalid("Las sesiones y comidas se importan como registros nuevos.");
        try
        {
            if (ExtendedKind(kind))
                return await StageImport(index, input, ct);
            var before = await Previous(kind, day, ct);
            var previousGoal = kind == "weight" ? await session.Reporting.GetEffectiveGoalAsync(day, ct) : null;
            var hasNewerWeight = kind == "weight" && await session.Wellness.HasWeightAfterAsync(day, ct);
            var result = await StageBusiness(input, kind, day, before, ct);
            if (!result.IsSuccess || result.Value is null)
                return Invalid(result.Error?.Detail ?? "El alimento, receta o día de rutina no está disponible en tu cuenta.");
            var value = result;
            var after = Shape(value.Value!);
            var fingerprint = Fingerprint(kind, day, after);
            var beforeHash = before == null ? null : Fingerprint(kind, day, Shape(before));
            var alreadyRecorded = beforeHash == fingerprint || !Daily(kind) && await AlreadyRecorded(kind, day, value.Value!, fingerprint, ct);
            MealRecipeResult? savedRecipe = null;
            if (value.Value is MealEntry recordedMeal && Parse<ConnectMealInput>(input.Data).SaveAsRecipe)
            {
                savedRecipe = await new MealRecipeLibrary(session).Ensure(recordedMeal, ct);
                // Adding a recipe for a previously imported meal must never log the meal again.
                if (alreadyRecorded)
                    session.Remove(recordedMeal);
                fingerprint = Fingerprint("meal-recipe", day, new
                {
                    meal = after,
                    recipeId = savedRecipe.Id
                });
                var display = JsonSerializer.SerializeToElement(after, Json).EnumerateObject().ToDictionary(p => p.Name, p => (object?)p.Value.Clone());
                display["savedRecipeId"] = savedRecipe.Id;
                display["savedRecipeName"] = savedRecipe.Name;
                after = display;
            }

            var row = new ConnectRow(index, kind, day, "ready", before != null ? "Actualiza un registro de este día." : null, JsonSerializer.SerializeToElement(after, Json), input.Estimated, input.Estimated ? note : null);
            if (savedRecipe is not null)
                row = row with
                {
                    Detail = alreadyRecorded ? "La comida ya está en tu diario. Se guardará como receta sin volver a sumarla." : "Se guardará la comida y también su receta privada para volver a usarla."
                };
            if (alreadyRecorded && (savedRecipe is null || !savedRecipe.Created))
                return new(row with
                {
                    Status = "duplicate",
                    Detail = "Ritmo ya tiene guardado este registro."
                });
            if (before != null && !input.ReplaceExisting)
                return new(row with
                {
                    Status = "invalid",
                    Detail = "Ya hay un registro para ese día. Marcá que querés actualizarlo."
                });
            if (kind == "weight")
            {
                var adjusted = session.Tracked<Goal>().FirstOrDefault(goal => goal.Day == day);
                if (adjusted is not null && (previousGoal is null
                    || Fingerprint("goal", day, GoalShape(previousGoal)) != Fingerprint("goal", day, GoalShape(adjusted))))
                    row = row with
                    {
                        Detail = "Se guardará el peso y se ajustará tu meta de calorías y macros desde esta fecha."
                    };
            }
            // Weight imports can also change a goal. Reject a stale review if its plan or newer measurements changed.
            var dependencies = kind == "weight" ? Fingerprint("weight-plan", day, new
            {
                weight = beforeHash,
                goal = previousGoal is null ? null : GoalShape(previousGoal),
                hasNewerWeight
            }) : beforeHash;
            return new(row, fingerprint, dependencies, alreadyRecorded ? null : value.Value switch
            {
                MealEntry m => m.Id,
                Workout w => w.Id,
                _ => null
            });
        }
        catch (JsonException error)
        {
            return Invalid(error.Path switch
            {
                "$.minutes" => "Revisá la duración: ingresá los minutos como número, por ejemplo 32,58.",
                "$.weightKg" => "Revisá el peso corporal: ingresá un número en kilos.",
                "$.distanceKm" => "Revisá la distancia: ingresá un número en kilómetros, o dejala vacía.",
                _ => "Los campos, números o unidades del registro no coinciden con el formato v1."
            });
        }
        catch (ApplicationProblem problem)
        {
            return Invalid(problem.Message);
        }
    }

    private async Task<bool> AlreadyRecorded(
        string kind,
        DateOnly day,
        object entity,
        string fingerprint,
        CancellationToken ct)
    {
        if (await session.Connect.ReceiptExistsAsync(fingerprint, ct))
            return true;
        if (entity is MealEntry meal)
        {
            var matches = await session.Connect.FindPotentialDuplicateMealsAsync(day, ct, meal);
            return matches.Any(item => Fingerprint(kind, day, Shape(item)) == fingerprint);
        }

        var workout = (Workout)entity;
        var sessions = await session.Connect.FindPotentialDuplicateWorkoutsAsync(day, ct, workout);
        return sessions.Any(item => Fingerprint(kind, day, Shape(item)) == fingerprint);
    }

    private async Task<object?> Previous(
        string kind,
        DateOnly day,
        CancellationToken ct)
    {
        return kind switch
        {
            "steps" => await session.Connect.FindPreviousStepsAsync(day, ct),
            "weight" => await session.Connect.FindPreviousWeightAsync(day, ct),
            "wellness" => await session.Connect.FindPreviousWellnessAsync(day, ct),
            _ => null
        };
    }
    private async Task<UseCaseResult> StageBusiness(
        ConnectRecord record,
        string kind,
        DateOnly day,
        object? before,
        CancellationToken ct)
    {
        var data = record.Data;
        switch (kind)
        {
            case "meal":
                var meal = await ResolveMeal(data, day, ct);
                if (meal.Source is not ("food" or "recipe" or "manual"))
                    throw new ApplicationProblem("Elegí un alimento, una receta o datos nutricionales manuales.");
                if (meal.Source == "manual"
                    && (!data.TryGetProperty("nutrition", out var numbers) || numbers.ValueKind != JsonValueKind.Object
                    || !new[]
                {
                    "calories",
                    "protein",
                    "carbs",
                    "fat"
                }.All(key => numbers.TryGetProperty(key, out _))))
                    throw new ApplicationProblem("Para una comida manual indicá calorías, proteína, carbohidratos y grasas.");
                return await nutrition.StageMeal(null, meal with
                {
                    Day = day,
                    MealType = MealType(meal.MealType),
                    Unit = Unit(meal.Unit)
                }, ct);
            case "training":
                var workout = await ResolveTraining(data, day, ct);
                if (workout.Exercises == null
                    || workout.Exercises.Any(e => e == null || e.RoutineExerciseId.HasValue && !workout.RoutineId.HasValue))
                    throw new ApplicationProblem("Indicá los ejercicios realizados y el día de rutina si vinculás ejercicios.");
                return await training.StageWorkout(null, workout with
                {
                    Day = day,
                    Effort = Effort(workout.Effort),
                    Exercises = workout.Exercises
                            .Select(e => e with { Effort = Effort(e.Effort) }).ToList()
                }, ct);
            case "cardio":
                var cardio = Parse<CardioInput>(data);
                return await training.StageCardio(null, cardio with
                {
                    Day = day,
                    Activity = Clean(cardio.Activity) ?? "",
                    Effort = Effort(cardio.Effort)
                }, ct);
            case "steps":
                if (!data.TryGetProperty("totalSteps", out _))
                    throw new ApplicationProblem("Falta el total de pasos.");
                return await wellnessCases.StageSteps(day, Parse<StepsInput>(data), ct);
            case "weight":
                return await wellnessCases.StageWeight(day, Parse<BodyWeightInput>(data), ct);
            default:
                var wellness = Parse<WellnessInput>(data);
                if (data.EnumerateObject().All(p => p.Value.ValueKind == JsonValueKind.Null || p.Name == "notes" && string.IsNullOrWhiteSpace(wellness.Notes)))
                    throw new ApplicationProblem("Completá al menos una medición o nota de Wellness.");
                if (before is WellnessEntry current)
                    wellness = new WellnessInput(wellness.SleepHours ?? current.SleepHours, wellness.SleepQuality ?? current.SleepQuality, wellness.Energy ?? current.Energy, wellness.Mood ?? current.Mood, wellness.Stress ?? current.Stress, wellness.Fatigue ?? current.Fatigue, wellness.Soreness ?? current.Soreness, wellness.Recovery ?? current.Recovery, wellness.Motivation ?? current.Motivation, wellness.BorgCr10 ?? current.BorgCr10, wellness.Notes ?? current.Notes);
                return await wellnessCases.StageWellness(day, wellness, ct);
        }
    }
}

