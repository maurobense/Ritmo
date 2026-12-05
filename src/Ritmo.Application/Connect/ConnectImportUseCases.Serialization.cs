using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases
{
    private static bool Daily(string kind) => kind is "steps" or "weight" or "wellness" or "goal";
    private static bool Receipted(string kind) => kind is "meal" or "training" or "cardio";
    private static bool CatalogKind(string kind) => kind is "routine" or "food" or "recipe" or "profile";
    private static bool ExtendedKind(string kind) => CatalogKind(kind) || kind is "load" or "goal";
    private static int ImportPriority(string kind)
    {
        return kind switch
        {
            "food" => 0,
            "recipe" => 1,
            "routine" => 2,
            "load" => 3,
            "profile" => 4,
            "goal" => 5,
            "weight" => 6,
            _ => 7
        };
    }
    private static string? Clean(string? value) => value?.Trim().ToLowerInvariant();
    private static string MealType(string? value)
    {
        return Clean(value) switch
        {
            "desayuno" => "breakfast",
            "almuerzo" => "lunch",
            "merienda" => "snack",
            "cena" => "dinner",
            string normalized => normalized,
            _ => ""
        };
    }
    private static string? Effort(string? value)
    {
        return Clean(value) switch
        {
            "suave" => "light",
            "moderado" => "moderate",
            "alto" or "intenso" => "hard",
            var normalized => normalized
        };
    }
    private static string? Unit(string? value)
    {
        return Clean(value) switch
        {
            "gramo" or "gramos" => "g",
            "mililitro" or "mililitros" => "ml",
            "porcion" or "porciones" => "porción",
            "unidades" => "unidad",
            var normalized => normalized
        };
    }
    private static object Shape(object entity)
    {
        return entity switch
        {
            MealEntry meal => new
            {
                meal.Name,
                meal.MealType,
                meal.Quantity,
                meal.ReferenceAmount,
                meal.Unit,
                meal.Nutrition,
                total = meal.Total,
                ingredients = meal.Ingredients
                .Select(i => new { i.Name, i.Quantity, i.Unit, i.ReferenceAmount, i.Nutrition }).ToArray()
            },
            Workout workout => new
            {
                workout.Name,
                workout.RoutineId,
                workout.Minutes,
                workout.WeightKg,
                workout.Effort,
                workout.CardioActivity,
                workout.DistanceKm,
                workout.Notes,
                workout.Calories,
                workout.ReportedCalories,
                workout.AverageMet,
                workout.MaxSpeedKph,
                workout.AveragePaceSecondsPerKm,
                exercises = workout.Exercises
                .Select(e => new { e.Name, e.RoutineExerciseId, e.Effort, e.Sets, e.Reps, e.RepsMax, e.LoadKg, e.LoadPlates, e.LoadNote, e.SupersetGroup, e.CompletedSets, e.Measurement, e.DurationSeconds, e.RestSeconds, e.DistanceMeters }).ToArray()
            },
            DailySteps steps => new
            {
                steps.TotalSteps
            },
            BodyWeight weight => new
            {
                weight.WeightKg
            },
            WellnessEntry w => new
            {
                w.SleepHours,
                w.SleepQuality,
                w.Energy,
                w.Mood,
                w.Stress,
                w.Fatigue,
                w.Soreness,
                w.Recovery,
                w.Motivation,
                w.BorgCr10,
                w.Notes
            },
            _ => throw new InvalidOperationException("Unknown record shape.")
        };
    }
    private static string Fingerprint(
        string kind,
        DateOnly day,
        object value)
    {
        // SQL may round-trip equivalent numbers with a different decimal scale.
        var json = JsonSerializer.SerializeToElement(new
        {
            kind,
            day,
            value
        }, Json);
        using var stream = new MemoryStream();
        using (var writer = new Utf8JsonWriter(stream))
            Canonical(writer, json);
        return Convert.ToHexString(SHA256.HashData(stream.ToArray()));
    }

    private static void Canonical(Utf8JsonWriter writer, JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Object)
        {
            writer.WriteStartObject();
            foreach (var property in value.EnumerateObject()
                .OrderBy(p => p.Name, StringComparer.Ordinal))
            {
                writer.WritePropertyName(property.Name);
                Canonical(writer, property.Value);
            }

            writer.WriteEndObject();
        }
        else if (value.ValueKind == JsonValueKind.Array)
        {
            writer.WriteStartArray();
            foreach (var child in value.EnumerateArray())
                Canonical(writer, child);
            writer.WriteEndArray();
        }
        else if (value.ValueKind == JsonValueKind.Number && value.TryGetDecimal(out var number))
            writer.WriteRawValue(number.ToString("G29", CultureInfo.InvariantCulture));
        else
            value.WriteTo(writer);
    }

    private static List<ConnectRow> ReadRows(ConnectBatch batch) => JsonSerializer.Deserialize<List<ConnectRow>>(batch.Rows, Json)!;
    private static ConnectPreview MakePreview(
        ConnectBatch batch,
        IReadOnlyList<ConnectRow> rows,
        Uri? origin)
    {
        return new(batch.Id, batch.ExpiresAt, origin == null ? null : new Uri(origin, $"/#connect/revisar/{batch.Id:D}").AbsoluteUri, rows, batch.AuthorizationId == null ? "json" : "mcp", batch.SavedAt != null ? "saved" : batch.ApprovedAt != null ? "approved" : "pending");
    }
}

