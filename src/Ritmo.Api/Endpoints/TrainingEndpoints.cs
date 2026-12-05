namespace Ritmo.Api.Endpoints;

internal static class TrainingEndpoints
{
    public static void MapTraining(this RouteGroupBuilder api)
    {
        api.MapPost(
            "/routines",
            (RoutineInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveRoutine(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/routines/{id:guid}",
            (Guid id, RoutineInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveRoutine(id, input, ct).ToHttpResultAsync());
        api.MapDelete(
            "/routines/{id:guid}",
            (Guid id, TrainingUseCases useCase, CancellationToken ct) => useCase.DeleteRoutineDay(id, ct).ToHttpResultAsync());
        api.MapPost(
            "/routine-plans",
            (RoutinePlanInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveRoutinePlan(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/routine-plans/{id:guid}",
            (Guid id, RoutinePlanInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveRoutinePlan(id, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/routine-plans/{id:guid}/active",
            (Guid id, TrainingUseCases useCase, CancellationToken ct) => useCase.ActivateRoutinePlan(id, ct).ToHttpResultAsync());
        api.MapPost(
            "/workouts",
            (WorkoutInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveWorkout(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/workouts/{id:guid}",
            (Guid id, WorkoutInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveWorkout(id, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/live-workouts/{id:guid}",
            (Guid id, WorkoutInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveWorkout(id, input, ct, live: true).ToHttpResultAsync());
        api.MapPost(
            "/cardio",
            (CardioInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveCardio(null, input, ct).ToHttpResultAsync());
        api.MapPut(
            "/cardio/{id:guid}",
            (Guid id, CardioInput input, TrainingUseCases useCase, CancellationToken ct) => useCase.SaveCardio(id, input, ct).ToHttpResultAsync());
        api.MapDelete(
            "/routine-plans/{id:guid}",
            (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<RoutinePlan>(id, ct, cardioOnly: false).ToHttpResultAsync());
        api.MapDelete(
            "/workouts/{id:guid}",
            (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<Workout>(id, ct, cardioOnly: false).ToHttpResultAsync());
        api.MapDelete(
            "/cardio/{id:guid}",
            (Guid id, DeleteRecordUseCase useCase, CancellationToken ct) => useCase.Execute<Workout>(id, ct, cardioOnly: true).ToHttpResultAsync());
    }
}

