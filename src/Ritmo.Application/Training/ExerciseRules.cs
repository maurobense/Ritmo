namespace Ritmo.Application.Training;

public static class ExerciseRules
{
    public static bool AreExercises([System.Diagnostics.CodeAnalysis.NotNullWhen(true)] List<ExerciseInput>? exercises)
    {
        return exercises is { Count: > 0 and <= 50 }
            && exercises.All(e => e is not null && IsName(e.Name) && e.Sets is >= 1 and <= 100
                && ExerciseMeasures.Valid(e.Measurement, e.Reps, e.RepsMax, e.DurationSeconds, e.RestSeconds, e.DistanceMeters)
                && IsLoad(e.LoadKg, e.LoadPlates)
                && (e.LoadNote is null || e.LoadNote.Trim().Length <= 120)
                && (e.SupersetGroup is null || e.SupersetGroup.Trim().Length is > 0 and <= 64));
    }
    public static bool AreSupersets(List<ExerciseInput> exercises)
    {
        return exercises.Where(e => !string.IsNullOrWhiteSpace(e.SupersetGroup))
            .GroupBy(e => e.SupersetGroup!.Trim(), StringComparer.OrdinalIgnoreCase)
            .All(group => group.Count() == 2 && group.Select(e => e.Sets).Distinct().Count() == 1);
    }
    public static bool AreCompletedSets(ExerciseInput exercise)
    {
        return exercise.CompletedSets is { Count: > 0 and <= 100 } sets
            && sets.All(s => s is not null && s.Number is >= 1 and <= 100 && IsLoad(s.LoadKg, s.LoadPlates)
                && ExerciseMeasures.Valid(exercise.Measurement, s.Reps, null, s.DurationSeconds, exercise.Measurement == "intervals" ? s.RestSeconds ?? exercise.RestSeconds : s.RestSeconds, s.DistanceMeters))
            && sets.Select(s => s.Number).Distinct().Count() == sets.Count;
    }
    public static Exercise ApplyExercise(
        ExerciseInput input,
        int position,
        Exercise? exercise = null)
    {
        var name = input.Name.Trim();
        exercise ??= new Exercise
        {
            Name = name
        };
        exercise.Name = name;
        exercise.Sets = input.Sets;
        exercise.Measurement = ExerciseMeasures.Kind(input.Measurement);
        exercise.Reps = exercise.Measurement == "reps" ? input.Reps : 0;
        exercise.RepsMax = exercise.Measurement == "reps" && input.RepsMax != input.Reps ? input.RepsMax : null;
        exercise.DurationSeconds = input.DurationSeconds;
        exercise.RestSeconds = input.RestSeconds;
        exercise.DistanceMeters = input.DistanceMeters;
        exercise.LoadKg = input.LoadKg;
        exercise.LoadPlates = input.LoadPlates;
        exercise.LoadNote = string.IsNullOrWhiteSpace(input.LoadNote) ? null : input.LoadNote.Trim();
        exercise.SupersetGroup = string.IsNullOrWhiteSpace(input.SupersetGroup) ? null : input.SupersetGroup.Trim();
        exercise.Position = position;
        return exercise;
    }
}

