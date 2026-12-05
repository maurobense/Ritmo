namespace Ritmo.Application.Abstractions.Persistence;

public interface IGoalsRepository
{
    ValueTask<Goal?> FindGoalOnDateAsync(DateOnly day, CancellationToken ct);
    Task<Goal?> GetEffectiveGoalForUpdateAsync(DateOnly day, CancellationToken ct);
}

