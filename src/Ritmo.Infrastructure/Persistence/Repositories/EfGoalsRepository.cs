using Microsoft.EntityFrameworkCore;
namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfGoalsRepository(RitmoDb db) : IGoalsRepository
{
    public ValueTask<Goal?> FindGoalOnDateAsync(DateOnly day, CancellationToken ct) => db.Goals.FindAsync([db.CurrentUserId, day], ct);

    public Task<Goal?> GetEffectiveGoalForUpdateAsync(DateOnly day, CancellationToken ct) => db.Goals
        .Where(goal => goal.Day <= day).OrderByDescending(goal => goal.Day).FirstOrDefaultAsync(ct);
}

