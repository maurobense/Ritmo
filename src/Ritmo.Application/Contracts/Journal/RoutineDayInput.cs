namespace Ritmo.Application.Contracts;

public record RoutineDayInput(
    string Name,
    List<ExerciseInput> Exercises,
    int? Weekday = null,
    Guid? Id = null);

