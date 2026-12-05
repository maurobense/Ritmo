namespace Ritmo.Application.Contracts;

public record RoutinePlanInput(
    string Name,
    List<RoutineDayInput> Days,
    string? Objective = null);

