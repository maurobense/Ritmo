using System.Text.Json;
using Ritmo;
using Ritmo.Application.Connect.Contracts;
using Ritmo.Application.Contracts;
using Ritmo.Application.Training;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class DomainAndContractTests
{
    [Fact]
    public void Workout_energy_weights_effort_by_performed_sets()
    {
        Exercise[] exercises =
        [
            new() { Name = "Press", Sets = 3, Effort = "hard" },
            new() { Name = "Remo", Sets = 3, Effort = "moderate" }
        ];
        Assert.Equal(394, Energy.WorkoutCalories(60, 100, exercises, null));
    }

    [Fact]
    public void Historical_nutrition_uses_the_recorded_reference_and_consumed_quantity()
    {
        var recorded = new MealEntry
        {
            Name = "Pollo",
            MealType = "lunch",
            Unit = "g",
            Quantity = 150,
            ReferenceAmount = 100,
            Nutrition = new Nutrients(165, 31, 0, 3.6m)
        };
        Assert.Equal(new Nutrients(247.5m, 46.5m, 0, 5.4m), recorded.Total);
    }

    [Fact]
    public void Intervals_keep_duration_and_rest_without_invented_repetitions()
    {
        var exercise = ExerciseInputNormalizer.Normalize(new ExerciseInput("Airbike", 10, 1, null,
                Measurement: "intervals", DurationSeconds: 30, RestSeconds: 15));
        Assert.Equal(0, exercise.Reps);
        Assert.Equal(30, exercise.DurationSeconds);
        Assert.Equal(15, exercise.RestSeconds);
        Assert.True(ExerciseMeasures.Valid(exercise.Measurement, exercise.Reps, exercise.RepsMax,
                exercise.DurationSeconds, exercise.RestSeconds, exercise.DistanceMeters));
    }

    [Fact]
    public void Connect_still_rejects_unknown_contract_fields()
    {
        const string payload = """{"version":1,"records":[],"unexpected":true}""";
        Assert.Throws<JsonException>(() => JsonSerializer.Deserialize<ConnectFile>(payload, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
    }
}

