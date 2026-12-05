using Microsoft.EntityFrameworkCore;
using Ritmo.Application.Notifications;

namespace Ritmo.Infrastructure.Notifications;

internal sealed class EfNotificationRepository(RitmoDb db) : INotificationRepository
{
    public Task<NotificationSettings?> Settings(CancellationToken ct) => db.Set<NotificationSettings>().FirstOrDefaultAsync(ct);
    public Task<List<NotificationPreference>> Preferences(CancellationToken ct) => db.Set<NotificationPreference>().ToListAsync(ct);
    public Task<List<DeviceSubscription>> Devices(CancellationToken ct) => db.Set<DeviceSubscription>().OrderByDescending(d => d.LastSeenAt).ToListAsync(ct);
    public Task<bool> EndpointOwnedByAnother(string hash, CancellationToken ct) => db.Set<DeviceSubscription>().IgnoreQueryFilters()
        .AnyAsync(s => s.EndpointHash == hash && s.Enabled && s.UserId != db.CurrentUserId, ct);
    public Task<List<UserNotification>> Inbox(int take, DateTimeOffset? before, CancellationToken ct) => db.Set<UserNotification>()
        .Where(n => !n.Hidden && n.Category != "rest" && (before == null || n.CreatedAt < before)).OrderByDescending(n => n.CreatedAt).ThenByDescending(n => n.Id).Take(take).ToListAsync(ct);
    public Task<int> Unread(CancellationToken ct) => db.Set<UserNotification>().CountAsync(n => !n.Hidden && n.Category != "rest" && n.ReadAt == null, ct);
    public async Task MarkRead(Guid[]? ids, DateTimeOffset now, CancellationToken ct) => await db.Set<UserNotification>()
        .Where(n => !n.Hidden && n.ReadAt == null && (ids == null || ids.Contains(n.Id)))
        .ExecuteUpdateAsync(set => set.SetProperty(n => n.ReadAt, now), ct);
    public Task<UserNotification?> Find(Guid id, CancellationToken ct) => db.Set<UserNotification>().FirstOrDefaultAsync(n => n.Id == id, ct);
    public Task<bool> Exists(string key, CancellationToken ct) => db.Set<UserNotification>().AnyAsync(n => n.DeduplicationKey == key, ct);
    public Task<List<UserNotification>> RestEvents(string prefix, CancellationToken ct) => db.Set<UserNotification>()
        .Where(n => n.Category == "rest" && n.DeduplicationKey.StartsWith(prefix)).ToListAsync(ct);
    // Jobs need every retained report for novelty checks; the HTTP history applies its own display limit.
    public Task<List<AutomaticReport>> Reports(CancellationToken ct) => db.Set<AutomaticReport>().OrderByDescending(r => r.CreatedAt).ToListAsync(ct);
    public async Task<NotificationSnapshot> Snapshot(DateOnly through, CancellationToken ct)
    {
        var from = through.AddDays(-89);
        return new(await db.Workouts.AsNoTracking().Where(w => w.Day <= through).Include(w => w.Exercises).ThenInclude(e => e.CompletedSets).AsSplitQuery().ToListAsync(ct),
            await db.Meals.AsNoTracking().Where(m => m.Day >= from && m.Day <= through).AsSplitQuery().ToListAsync(ct),
            await db.BodyWeights.AsNoTracking().Where(w => w.Day <= through).OrderBy(w => w.Day).ToListAsync(ct),
            await db.Wellness.AsNoTracking().Where(w => w.Day >= from && w.Day <= through).ToListAsync(ct),
            await db.Water.AsNoTracking().Where(w => w.Day >= from && w.Day <= through).ToListAsync(ct),
            await db.Steps.AsNoTracking().Where(w => w.Day >= from && w.Day <= through).ToListAsync(ct),
            await db.Goals.AsNoTracking().Where(g => g.Day <= through).OrderByDescending(g => g.Day).ToListAsync(ct),
            await db.RoutinePlans.AsNoTracking().Where(p => p.IsActive).Include(p => p.Days).ThenInclude(d => d.Exercises).AsSplitQuery().ToListAsync(ct),
            await db.SheetLoads.AsNoTracking().Where(l => l.Day <= through).ToListAsync(ct),
            await db.WaterGoals.AsNoTracking().Where(w => w.Day <= through).OrderByDescending(w => w.Day).ToListAsync(ct));
    }
    public Task<List<Guid>> DueUsers(DateTimeOffset now, CancellationToken ct) => db.Accounts.Where(a => a.PasswordHash != null
        && (!db.Set<NotificationSettings>().IgnoreQueryFilters().Any(s => s.UserId == a.Id && s.NextScanAt > now)
            || db.Set<NotificationDelivery>().IgnoreQueryFilters().Any(d => d.UserId == a.Id && d.State == "pending" && d.NextAttemptAt <= now && (d.LeaseUntil == null || d.LeaseUntil <= now))))
        .OrderBy(a => a.Id).Select(a => a.Id).Take(100).ToListAsync(ct);
    public Task<List<NotificationDelivery>> DueDeliveries(DateTimeOffset now, CancellationToken ct) => db.Set<NotificationDelivery>()
        .Where(d => d.State == "pending" && d.NextAttemptAt <= now && (d.LeaseUntil == null || d.LeaseUntil <= now))
        .OrderBy(d => d.NextAttemptAt).Take(10).ToListAsync(ct);
    public async Task<bool> Claim(Guid id, Guid lease, DateTimeOffset now, CancellationToken ct)
    {
        var claimed = await db.Set<NotificationDelivery>().Where(d => d.Id == id && d.State == "pending" && (d.LeaseUntil == null || d.LeaseUntil <= now))
            .ExecuteUpdateAsync(set => set.SetProperty(d => d.LeaseId, lease).SetProperty(d => d.LeaseUntil, now.AddMinutes(2)), ct) == 1;
        if (claimed)
            await db.Entry(db.Set<NotificationDelivery>().Local.Single(d => d.Id == id)).ReloadAsync(ct);
        return claimed;
    }
    public async Task<bool> ClaimDispatch(Guid lease, DateTimeOffset now, CancellationToken ct) => await db.Set<NotificationSettings>()
        .Where(s => s.DispatchUntil == null || s.DispatchUntil <= now).ExecuteUpdateAsync(set => set
            .SetProperty(s => s.DispatchLease, lease).SetProperty(s => s.DispatchUntil, now.AddMinutes(2)), ct) == 1;
    public async Task ReleaseDispatch(Guid lease, CancellationToken ct) => await db.Set<NotificationSettings>()
        .Where(s => s.DispatchLease == lease).ExecuteUpdateAsync(set => set.SetProperty(s => s.DispatchUntil, (DateTimeOffset?)null).SetProperty(s => s.DispatchLease, (Guid?)null), ct);
    public Task<int> SentToday(DateTimeOffset since, DateTimeOffset until, CancellationToken ct) => db.Set<NotificationDelivery>()
        .Where(d => d.SentAt >= since && d.SentAt < until
            && db.Set<UserNotification>().Any(n => n.Id == d.NotificationId && n.Category != "rest")).Select(d => d.NotificationId).Distinct().CountAsync(ct);
    public Task<List<NotificationDelivery>> DeliveryHistory(CancellationToken ct) => db.Set<NotificationDelivery>().AsNoTracking()
        .OrderByDescending(d => d.NextAttemptAt).Take(50).ToListAsync(ct);
    public async Task Cleanup(DateTimeOffset now, CancellationToken ct)
    {
        // Keep deduplication tombstones longer than any reminder catch-up or pattern cooldown.
        await db.Set<NotificationDelivery>().Where(d => d.NextAttemptAt < now.AddDays(-14) && d.State != "pending").ExecuteDeleteAsync(ct);
        await db.Set<NotificationDelivery>().Where(d => d.NextAttemptAt < now.AddDays(-7)).ExecuteDeleteAsync(ct);
        await db.Set<NotificationDelivery>().Where(d => db.Set<UserNotification>().Any(n => n.Id == d.NotificationId && n.Category == "rest" && n.CreatedAt < now.AddDays(-2))).ExecuteDeleteAsync(ct);
        await db.Set<UserNotification>().Where(n => n.Category == "rest" && n.CreatedAt < now.AddDays(-2)).ExecuteDeleteAsync(ct);
        await db.Set<UserNotification>().Where(n => n.CreatedAt < now.AddDays(-90)).ExecuteDeleteAsync(ct);
        await db.Set<AutomaticReport>().Where(r => r.CreatedAt < now.AddDays(-180)).ExecuteDeleteAsync(ct);
        await db.Set<DeviceSubscription>().Where(d => !d.Enabled && d.LastSeenAt < now.AddDays(-90)
            && !db.Set<NotificationDelivery>().Any(x => x.SubscriptionId == d.Id)).ExecuteDeleteAsync(ct);
    }
}
