namespace Ritmo.Application.Contracts;

public record RoutineInput(
    string Name,
    List<ExerciseInput> Exercises,
    int? Weekday = null);

