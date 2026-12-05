namespace Ritmo.Application.Abstractions.Persistence;

public interface IConnectReadRepository
{
    Task<List<RoutineSummary>> ListRoutineSummariesAsync(CancellationToken ct);
    Task<Goal?> GetEffectiveGoalAsync(CancellationToken token, DateOnly today);
    Task<BodyWeight?> GetLatestWeightAsync(CancellationToken token, DateOnly today);
    Task<decimal?> GetHeightAsync(CancellationToken token);
    Task<List<RoutinePlan>> ListRoutinePageAsync(int offset, CancellationToken token);
    Task<Routine?> GetRoutineDayAsync(Guid routineDayId, CancellationToken token);
    Task<List<Recipe>> SearchRecipesAsync(
        CancellationToken token,
        string term,
        int skip);
}

