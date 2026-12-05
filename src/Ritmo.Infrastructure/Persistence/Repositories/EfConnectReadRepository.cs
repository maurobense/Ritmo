using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfConnectReadRepository(RitmoDb db) : IConnectReadRepository
{
    public Task<List<RoutineSummary>> ListRoutineSummariesAsync(CancellationToken ct)
    {
        return db.RoutinePlans.OrderByDescending(p => p.IsActive)
            .ThenBy(p => p.Name)

            .Select(p => new RoutineSummary(p.Id, p.Name, p.IsActive))
            .Take(30)
            .ToListAsync(ct);
    }
    public Task<Goal?> GetEffectiveGoalAsync(CancellationToken token, DateOnly today)
    {
        return db.Goals.AsNoTracking().Where(g => g.Day <= today)
            .OrderByDescending(g => g.Day)
            .FirstOrDefaultAsync(token);
    }
    public Task<BodyWeight?> GetLatestWeightAsync(CancellationToken token, DateOnly today)
    {
        return db.BodyWeights.AsNoTracking().Where(w => w.Day <= today)
            .OrderByDescending(w => w.Day)
            .FirstOrDefaultAsync(token);
    }
    public Task<decimal?> GetHeightAsync(CancellationToken token) => db.Profiles.Select(p => (decimal?)p.HeightCm)
        .FirstOrDefaultAsync(token);

    public Task<List<RoutinePlan>> ListRoutinePageAsync(int offset, CancellationToken token)
    {
        return db.RoutinePlans.AsNoTracking().OrderByDescending(p => p.IsActive)
            .ThenBy(p => p.Name)
            .ThenBy(p => p.Id)

            .Skip(Math.Max(0, offset))
            .Take(20)
            .Include(p => p.Days.OrderBy(d => d.Position))
            .ToListAsync(token);
    }
    public Task<Routine?> GetRoutineDayAsync(Guid routineDayId, CancellationToken token)
    {
        return db.Routines.AsNoTracking()
            .Include(d => d.Exercises.OrderBy(e => e.Position))

            .SingleOrDefaultAsync(d => d.Id == routineDayId, token);
    }
    public Task<List<Recipe>> SearchRecipesAsync(
        CancellationToken token,
        string term,
        int skip)
    {
        return db.Recipes.AsNoTracking().Where(r => r.Name.Contains(term))
            .OrderBy(r => r.Name)
            .ThenBy(r => r.Id)

            .Skip(skip)
            .Take(20)
            .Include(r => r.Ingredients.OrderBy(i => i.Position))
            .ThenInclude(i => i.Food)
            .ToListAsync(token);
    }
}

