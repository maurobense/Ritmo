namespace Ritmo.Application.Contracts;

public record ExerciseInput(
    string Name,
    int Sets,
    int Reps,
    decimal? LoadKg,
    int? RepsMax = null,
    decimal? LoadPlates = null,
    string? LoadNote = null,
    Guid? Id = null,
    Guid? RoutineExerciseId = null,
    List<SetInput>? CompletedSets = null,
    string? Effort = null,
    string? Measurement = null,
    int? DurationSeconds = null,
    int? RestSeconds = null,
    decimal? DistanceMeters = null,
    string? SupersetGroup = null);

