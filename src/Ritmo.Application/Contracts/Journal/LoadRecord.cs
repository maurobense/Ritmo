namespace Ritmo.Application.Contracts;

public record LoadRecord(
    DateOnly Day,
    [property: System.Text.Json.Serialization.JsonIgnore] DateTimeOffset? RecordedAt,
    Guid? RoutineId,
    Guid? RoutineExerciseId,
    string RoutineName,
    string ExerciseName,
    decimal? LoadKg,
    decimal? LoadPlates,
    string? LoadNote,
    int? Sets,
    int? Reps,
    int? RepsMax,
    string Source,
    List<WorkoutSet>? CompletedSets,
    string? Effort,
    string Measurement = "reps",
    int? DurationSeconds = null,
    int? RestSeconds = null,
    decimal? DistanceMeters = null);

