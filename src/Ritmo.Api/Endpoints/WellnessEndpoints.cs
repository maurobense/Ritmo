namespace Ritmo.Api.Endpoints;

internal static class WellnessEndpoints
{
    public static void MapWellness(this RouteGroupBuilder api)
    {
        api.MapPut("/water/{day}",
            (DateOnly day, WaterInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveWater(day, input, ct).ToHttpResultAsync());
        api.MapGet("/water-history/{through}",
            (DateOnly through, WellnessUseCases useCase, CancellationToken ct) => useCase.WaterHistory(through, ct).ToHttpResultAsync());
        api.MapPut("/water-goals/{day}",
            (DateOnly day, WaterGoalInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveWaterGoal(day, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/steps/{day}",
            (DateOnly day, StepsInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveSteps(day, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/profile",
            (ProfileInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveProfile(input, ct).ToHttpResultAsync());
        api.MapPut(
            "/weights/{day}",
            (DateOnly day, BodyWeightInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveWeight(day, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/wellness/{day}",
            (DateOnly day, WellnessInput input, WellnessUseCases useCase, CancellationToken ct) => useCase.SaveWellness(day, input, ct).ToHttpResultAsync());
    }
}

