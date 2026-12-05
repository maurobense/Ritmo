namespace Ritmo.Application.Contracts;

public record WellnessInput(
    decimal? SleepHours,
    int? SleepQuality,
    int? Energy,
    int? Mood,
    int? Stress,
    int? Fatigue,
    int? Soreness,
    int? Recovery,
    int? Motivation,
    decimal? BorgCr10,
    string? Notes);

