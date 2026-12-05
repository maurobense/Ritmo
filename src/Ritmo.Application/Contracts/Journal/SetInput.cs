namespace Ritmo.Application.Contracts;

public record SetInput(
    int Number,
    int Reps,
    decimal? LoadKg,
    decimal? LoadPlates,
    int? DurationSeconds = null,
    int? RestSeconds = null,
    decimal? DistanceMeters = null);

