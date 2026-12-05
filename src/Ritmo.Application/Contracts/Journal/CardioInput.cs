namespace Ritmo.Application.Contracts;

public record CardioInput(
    DateOnly Day,
    string Activity,
    decimal Minutes,
    decimal WeightKg,
    string? Effort,
    decimal? DistanceKm = null,
    string? Notes = null,
    int? ReportedCalories = null,
    decimal? AverageMet = null,
    decimal? MaxSpeedKph = null,
    int? AveragePaceSecondsPerKm = null);

