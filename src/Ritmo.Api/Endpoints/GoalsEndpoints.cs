namespace Ritmo.Api.Endpoints;

internal static class GoalsEndpoints
{
    public static void MapGoals(this RouteGroupBuilder api)
    {
        api.MapPut(
            "/goals/{day}",
            (DateOnly day, GoalInput input, GoalUseCases useCase, CancellationToken ct) => useCase.SaveGoal(day, input, ct).ToHttpResultAsync());
    }
}

