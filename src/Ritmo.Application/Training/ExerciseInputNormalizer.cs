using static Ritmo.ExerciseMeasures;
namespace Ritmo.Application.Training;

public static class ExerciseInputNormalizer
{

    public static ExerciseInput Normalize(ExerciseInput input)
    {
        var first = input.CompletedSets?.FirstOrDefault();
        var seconds = input.DurationSeconds ?? first?.DurationSeconds;
        var meters = input.DistanceMeters ?? first?.DistanceMeters;
        var rest = input.RestSeconds ?? first?.RestSeconds;
        var kind = input.Measurement is null
        ? seconds.HasValue && meters.HasValue ? "invalid"
        : rest.HasValue ? "intervals" : seconds.HasValue ? "time" : meters.HasValue ? "distance" : "reps"
        : Kind(input.Measurement);
        return input with
        {
            Measurement = kind,
            Reps = kind == "reps" ? input.Reps : 0,
            RepsMax = kind == "reps" ? input.RepsMax : null,
            DurationSeconds = seconds,
            RestSeconds = rest,
            DistanceMeters = meters
        };
    }

}

