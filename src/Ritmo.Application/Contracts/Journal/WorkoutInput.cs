namespace Ritmo.Application.Contracts;

public record WorkoutInput(
    DateOnly Day,
    string Name,
    decimal Minutes,
    decimal WeightKg,
    string? Effort,
    List<ExerciseInput> Exercises,
    Guid? RoutineId = null);

