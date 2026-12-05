using System.Text.Json.Serialization;
namespace Ritmo;

public static class Energy
{
    public static readonly IReadOnlyDictionary<string, decimal> Met = new Dictionary<string, decimal>
    {
        ["light"] = 3m,
        ["moderate"] = 3.5m,
        ["hard"] = 6m
    };

    // Representative intensities from the adult Compendium of Physical Activities.
    public static readonly IReadOnlyDictionary<string, CardioActivity> CardioActivities = new Dictionary<string, CardioActivity>
    {
        ["walking"] = new("Caminata", 100, EffortLevels(2.8m, 3.8m, 4.8m)),
        ["running"] = new("Trote o carrera", 160, EffortLevels(6.5m, 7.5m, 9.8m)),
        ["cycling"] = new("Bicicleta", 0, EffortLevels(4m, 6.8m, 9m)),
        ["elliptical"] = new("Elíptico", 0, EffortLevels(3.5m, 5m, 9m)),
        ["rowing"] = new("Remo", 0, EffortLevels(3.5m, 5m, 7.5m)),
        ["swimming"] = new("Natación", 0, EffortLevels(4.8m, 5.8m, 9.8m)),
        ["stairs"] = new("Escaladora o escaleras", 70, EffortLevels(4.5m, 6.8m, 9.3m)),
        ["other"] = new("Otro cardio", 0, EffortLevels(3.5m, 5m, 7.5m))
    };

    private static Dictionary<string, decimal> EffortLevels(
        decimal light,
        decimal moderate,
        decimal hard)
    {
        return new()
        {
            ["light"] = light,
            ["moderate"] = moderate,
            ["hard"] = hard
        };
    }
    public static int WorkoutCalories(
        decimal minutes,
        decimal weightKg,
        IReadOnlyList<Exercise> exercises,
        string? legacyEffort)
    {
        // Divide the recorded session time proportionally to the sets performed at each effort.
        var activeMet = exercises.Sum(e => (Met[e.Effort ?? legacyEffort!] - 1m) * e.Sets) / exercises.Sum(e => e.Sets);
        return ActiveCalories(minutes, weightKg, activeMet);
    }

    public static int ActiveCalories(
        decimal minutes,
        decimal weightKg,
        decimal activeMet)
    {
        return (int)Math.Round(activeMet * 3.5m * weightKg * minutes / 200m, MidpointRounding.AwayFromZero);
    }
    public static int EstimatedCardioSteps(string? activity, decimal minutes)
    {
        return activity is not null && CardioActivities.TryGetValue(activity, out var cardio)
        ? (int)Math.Round(cardio.StepsPerMinute * minutes, MidpointRounding.AwayFromZero) : 0;
    }
    public static int CreditedCalories(int burned, int credit)
    {
        return (int)Math.Round(burned * credit / 100m, MidpointRounding.AwayFromZero);
    }
    // Net walking energy at about 100 steps/min and 3 MET, above 1 MET at rest.
    public static int WalkingCalories(int steps, decimal weightKg)
    {
        return (int)Math.Round(steps * 2m * 3.5m * weightKg / 20000m, MidpointRounding.AwayFromZero);
    }
}

