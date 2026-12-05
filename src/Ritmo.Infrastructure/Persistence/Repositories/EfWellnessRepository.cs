using Microsoft.EntityFrameworkCore;
namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfWellnessRepository(RitmoDb db) : IWellnessRepository
{
    public ValueTask<WaterIntake?> FindWaterAsync(DateOnly day, CancellationToken ct) => db.Water.FindAsync([db.CurrentUserId, day], ct);
    public ValueTask<WaterGoal?> FindWaterGoalAsync(DateOnly day, CancellationToken ct) => db.WaterGoals.FindAsync([db.CurrentUserId, day], ct);
    public Task<WaterGoal?> EffectiveWaterGoalAsync(DateOnly day, CancellationToken ct) => db.WaterGoals.AsNoTracking()
        .Where(row => row.Day <= day).OrderByDescending(row => row.Day).FirstOrDefaultAsync(ct);
    public Task<List<WaterIntake>> ListWaterAsync(DateOnly start, DateOnly through, CancellationToken ct) => db.Water.AsNoTracking()
        .Where(row => row.Day >= start && row.Day <= through).OrderBy(row => row.Day).ToListAsync(ct);
    public ValueTask<DailySteps?> FindStepsAsync(DateOnly day, CancellationToken ct) => db.Steps.FindAsync([db.CurrentUserId, day], ct);

    public ValueTask<WellnessEntry?> FindWellnessAsync(DateOnly day, CancellationToken ct)
    {
        return db.Wellness.FindAsync([db.CurrentUserId, day], ct);
    }
    public ValueTask<PersonalProfile?> FindProfileAsync(CancellationToken ct) => db.Profiles.FindAsync([db.CurrentUserId, 1], ct);

    public ValueTask<BodyWeight?> FindWeightAsync(DateOnly day, CancellationToken ct) => db.BodyWeights.FindAsync([db.CurrentUserId, day], ct);

    public Task<bool> HasWeightAfterAsync(DateOnly day, CancellationToken ct) => db.BodyWeights.AnyAsync(weight => weight.Day > day, ct);

}

