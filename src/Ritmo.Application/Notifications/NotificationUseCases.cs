using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace Ritmo.Application.Notifications;

public sealed class NotificationUseCases(IRitmoSession session, INotificationRepository repository, IPushSender sender, TimeProvider clock)
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    internal static string Hash(string text) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(text))).ToLowerInvariant();

    internal async Task<(NotificationSettings Settings, List<NotificationPreference> Preferences)> Ensure(CancellationToken ct)
    {
        var settings = await repository.Settings(ct);
        if (settings is null)
        {
            settings = new()
            {
                UserId = session.CurrentUserId
            };
            session.Add(settings);
        }
        var preferences = await repository.Preferences(ct);
        foreach (var category in NotificationRules.Categories.Where(c => preferences.All(p => p.Category != c.Id)))
        {
            var item = NotificationRules.Default(session.CurrentUserId, category);
            session.Add(item);
            preferences.Add(item);
        }
        return (settings, preferences);
    }

    public async Task<UseCaseResult> Overview(string? csrfToken, CancellationToken ct)
    {
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        await session.AcquireAccountLockAsync(ct);
        var (settings, preferences) = await Ensure(ct);
        await session.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        var devices = await repository.Devices(ct);
        return UseCaseResult.Ok(new
        {
            csrfToken,
            settings,
            preferences,
            categories = NotificationRules.Categories,
            push = sender.Configuration,
            devices = devices.Select(DeviceView),
            unread = await repository.Unread(ct)
        });
    }

    private static object DeviceView(DeviceSubscription device) => new
    {
        device.Id,
        device.DeviceId,
        device.Name,
        device.Enabled,
        device.CreatedAt,
        device.LastSeenAt,
        device.ExpiresAt
    };

    public async Task<UseCaseResult> SaveSettings(NotificationSettingsInput input, CancellationToken ct)
    {
        if (input is null || input.Preferences is null || input.Preferences.Any(p => p is null) || input.Preferences.Length != NotificationRules.Categories.Length
            || input.Preferences.Select(p => p.Category).Distinct().Count() != input.Preferences.Length
            || !NotificationRules.ValidTime(input.QuietStart) || !NotificationRules.ValidTime(input.QuietEnd)
            || input.MaxDailyPush is < 1 or > 10 || input.TimeZone is not { Length: > 0 and <= 100 })
            return Invalid("Revisá los horarios y el límite diario.");
        if (input.TimeZone != "UTC" && !input.TimeZone.Contains('/'))
            return Invalid("Elegí una zona horaria de la lista.");
        try
        {
            _ = TimeZoneInfo.FindSystemTimeZoneById(input.TimeZone);
        }
        catch (Exception error) when (error is TimeZoneNotFoundException or InvalidTimeZoneException) { return Invalid("Elegí una zona horaria válida."); }
        foreach (var item in input.Preferences)
        {
            var category = NotificationRules.Categories.FirstOrDefault(c => c.Id == item.Category);
            if (category is null || (!category.Available && item.Enabled) || item.Days is < 1 or > 127
                || item.Times is not { Length: >= 1 and <= 6 } || item.Times.Any(t => !NotificationRules.ValidTime(t)))
                return Invalid("Revisá las categorías, días y horarios.");
        }
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        await session.AcquireAccountLockAsync(ct);
        var (settings, preferences) = await Ensure(ct);
        settings.TimeZone = input.TimeZone;
        settings.PushEnabled = input.PushEnabled;
        settings.SensitivePreview = input.SensitivePreview;
        settings.QuietStart = input.QuietStart;
        settings.QuietEnd = input.QuietEnd;
        settings.MaxDailyPush = input.MaxDailyPush;
        foreach (var item in input.Preferences)
        {
            var p = preferences.Single(p => p.Category == item.Category);
            p.Enabled = item.Enabled;
            p.PushEnabled = item.PushEnabled;
            p.Times = string.Join(',', item.Times.Distinct().Order());
            p.Days = item.Days;
        }
        await session.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return UseCaseResult.NoContent();
    }

    public async Task<UseCaseResult> Subscribe(SubscriptionInput input, CancellationToken ct)
    {
        if (!sender.Configuration.Configured)
            return Invalid("El servidor todavía no tiene configuradas las claves de notificaciones.");
        if (input is null || input.DeviceId == Guid.Empty || string.IsNullOrWhiteSpace(input.Name) || input.Name.Length > 60
            || input.Endpoint is not { Length: <= 2048 } || !sender.AllowedEndpoint(input.Endpoint) || input.Keys is null
            || !ValidKey(input.Keys.P256dh, 65) || !ValidKey(input.Keys.Auth, 16))
            return Invalid("No se pudo vincular este dispositivo. Probá activar los avisos otra vez.");
        var now = clock.GetUtcNow();
        DateTimeOffset? expires = null;
        if (input.ExpirationTime is not null)
        {
            try
            {
                expires = DateTimeOffset.FromUnixTimeMilliseconds(input.ExpirationTime.Value);
            }
            catch (ArgumentOutOfRangeException) { return Invalid("La suscripción no es válida."); }
            if (expires <= now)
                return Invalid("La suscripción venció. Activá los avisos otra vez.");
        }
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var hash = Hash(input.Endpoint);
        if (await repository.EndpointOwnedByAnother(hash, ct))
            return UseCaseResult.Failure(FailureKind.Conflict, "Este navegador está vinculado a otra cuenta. Cerrá esa sesión y volvé a activar los avisos.");
        var devices = await repository.Devices(ct);
        var device = devices.FirstOrDefault(d => d.EndpointHash == hash);
        if (device is null && devices.Count(d => d.Enabled) >= 10)
            return Invalid("Podés vincular hasta diez dispositivos. Quitá uno que ya no uses.");
        foreach (var previous in devices.Where(d => d.DeviceId == input.DeviceId && d != device))
            previous.Enabled = false;
        if (device is null)
        {
            device = new()
            {
                UserId = session.CurrentUserId,
                Endpoint = input.Endpoint,
                EndpointHash = hash,
                P256dh = input.Keys.P256dh,
                Auth = input.Keys.Auth,
                PasswordVersion = "",
                Name = input.Name,
                CreatedAt = now
            };
            session.Add(device);
        }
        device.DeviceId = input.DeviceId;
        device.Name = input.Name.Trim();
        device.P256dh = input.Keys.P256dh;
        device.Auth = input.Keys.Auth;
        device.LastSeenAt = now;
        device.ExpiresAt = expires;
        device.Enabled = true;
        var account = await session.Accounts.FindInitializedAccountAsync(ct, session.CurrentUserId);
        if (account is null)
            return UseCaseResult.Failure(FailureKind.Unauthenticated, "Volvé a iniciar sesión.");
        device.PasswordVersion = AccountUseCases.PasswordVersion(account.PasswordHash!);
        var (settings, _) = await Ensure(ct);
        settings.PushEnabled = true;
        await session.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return UseCaseResult.Ok(DeviceView(device));
    }

    private static bool ValidKey(string? key, int length)
    {
        if (key is null || key.Length > 150)
            return false;
        try
        {
            var raw = Convert.FromBase64String(key.Replace('-', '+').Replace('_', '/').PadRight((key.Length + 3) / 4 * 4, '='));
            return raw.Length == length && (length != 65 || raw[0] == 4);
        }
        catch (FormatException) { return false; }
    }

    public async Task<UseCaseResult> RemoveDevice(Guid id, CancellationToken ct)
    {
        var device = (await repository.Devices(ct)).FirstOrDefault(d => d.Id == id);
        if (device is null)
            return Missing();
        device.Enabled = false;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.NoContent();
    }
    public async Task Disconnect(Guid deviceId, CancellationToken ct)
    {
        foreach (var device in (await repository.Devices(ct)).Where(d => d.DeviceId == deviceId))
            device.Enabled = false;
        await session.SaveChangesAsync(ct);
    }
    public async Task<UseCaseResult> Inbox(int? take, DateTimeOffset? before, CancellationToken ct) => UseCaseResult.Ok(new
    {
        items = await repository.Inbox(Math.Clamp(take ?? 30, 1, 50), before, ct),
        unread = await repository.Unread(ct)
    });
    public async Task<UseCaseResult> Activity(CancellationToken ct) => UseCaseResult.Ok(new { unread = await repository.Unread(ct) });
    public async Task<UseCaseResult> Read(NotificationReadInput input, CancellationToken ct)
    {
        if (input.Ids?.Length > 100)
            return Invalid("Marcá hasta cien avisos a la vez.");
        await repository.MarkRead(input.Ids, clock.GetUtcNow(), ct);
        return UseCaseResult.NoContent();
    }
    public async Task<UseCaseResult> Hide(Guid id, CancellationToken ct)
    {
        var row = await repository.Find(id, ct);
        if (row is null)
            return Missing();
        row.Hidden = true;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.NoContent();
    }
    public async Task<UseCaseResult> Reports(CancellationToken ct, bool includeComparisons = false)
    {
        var settings = await repository.Settings(ct) ?? new NotificationSettings();
        var now = clock.GetUtcNow();
        var day = DateOnly.FromDateTime(NotificationRules.Local(settings, now).DateTime);
        var snapshot = await repository.Snapshot(day.AddDays(-1), ct);
        var series = AutomaticReportBuilder.Series(snapshot, day.AddDays(-1));
        var coverage = PatternComparisons.Coverage(series);
        return UseCaseResult.Ok(new
        {
            current = includeComparisons ? CurrentComparisons.Build(snapshot, day.AddDays(-1), now) : null,
            coverage = new
            {
                through = day.AddDays(-1),
                metrics = series.Values.Where(s => s.Points.Count > 0).Select(s => new { s.Key, s.Label, registeredDays = s.Points.Count }),
                combinations = coverage.Length,
                eligible = coverage.Count(c => c.Eligible),
                comparisons = coverage.OrderByDescending(c => c.FirstKey == "steps" && c.SecondKey == "calories" && c.LagDays == 0)
                    .ThenByDescending(c => c.Samples).ThenBy(c => c.LagDays).DistinctBy(c => PatternComparisons.PairIdentity(c.FirstKey, c.SecondKey)).Take(8)
            },
            // Older installed clients understand only weekly reports and statistical findings.
            reports = (await repository.Reports(ct)).Where(r => includeComparisons || r.Kind != "observation").Take(60).Select(r => new
            {
                r.Id,
                r.Kind,
                r.Title,
                r.Summary,
                r.From,
                r.Through,
                r.CreatedAt,
                evidence = JsonSerializer.Deserialize<JsonElement>(r.Evidence, Json)
            })
        });
    }
    public async Task<UseCaseResult> History(CancellationToken ct) => UseCaseResult.Ok(await repository.DeliveryHistory(ct));

    public async Task<UseCaseResult> Test(Guid deviceId, CancellationToken ct)
    {
        var device = (await repository.Devices(ct)).FirstOrDefault(d => d.DeviceId == deviceId && d.Enabled);
        if (device is null || !sender.Configuration.Configured)
            return Invalid("Activá las notificaciones en este dispositivo primero.");
        var now = clock.GetUtcNow();
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        await session.AcquireAccountLockAsync(ct);
        var key = $"test:{device.Id}:{now.ToUnixTimeSeconds() / 60}";
        if (!await repository.Exists(key, ct))
        {
            var row = NewNotification("test", key, "Ritmo está conectado", "Los avisos de este dispositivo están listos.", "#cuenta/notificaciones", now);
            session.Add(row);
            session.Add(new NotificationDelivery { UserId = session.CurrentUserId, NotificationId = row.Id, SubscriptionId = device.Id, NextAttemptAt = now });
            await session.SaveChangesAsync(ct);
        }
        await tx.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            queued = true
        });
    }

    public async Task<UseCaseResult> Rest(RestTimerInput input, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        if (input.DeviceId == Guid.Empty || input.WorkoutId == Guid.Empty
            || input.Revision < now.AddDays(-1).ToUnixTimeMilliseconds() || input.Revision > now.AddMinutes(5).ToUnixTimeMilliseconds()
            || input.EndsAt is { } end && (end <= now || end > now.AddHours(1)))
            return Invalid("El descanso venció o tiene una duración inválida.");
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        await session.AcquireAccountLockAsync(ct);
        var prefix = $"rest:{input.DeviceId:D}:{input.WorkoutId:D}:";
        var previous = await repository.RestEvents(prefix, ct);
        // A delayed request must never resurrect a cancelled or extended timer.
        if (previous.Any(n => long.TryParse(n.DeduplicationKey[prefix.Length..], out var revision) && revision >= input.Revision))
        {
            await tx.CommitAsync(ct);
            return UseCaseResult.Ok(new
            {
                scheduled = false,
                stale = true
            });
        }
        var (settings, _) = await Ensure(ct);
        var device = (await repository.Devices(ct)).FirstOrDefault(d => d.DeviceId == input.DeviceId && d.Enabled && (d.ExpiresAt == null || d.ExpiresAt > now));
        if (input.EndsAt != null && (device is null || !settings.PushEnabled || !sender.Configuration.Configured))
            return Invalid("Activá los avisos de este dispositivo en Notificaciones primero.");
        foreach (var row in previous)
            row.Hidden = true;
        // A cancellation is also persisted as an ordering tombstone, without a delivery.
        var notification = NewNotification("rest", prefix + input.Revision.ToString(CultureInfo.InvariantCulture),
            "Descanso terminado", "Tu próxima serie te espera. Abrí Ritmo para seguir.", "#entrenamiento", now);
        notification.Hidden = input.EndsAt is null;
        notification.ReadAt = now;
        notification.ExpiresAt = (input.EndsAt ?? now).AddSeconds(90);
        session.Add(notification);
        if (input.EndsAt is { } due)
            session.Add(new NotificationDelivery { UserId = session.CurrentUserId, NotificationId = notification.Id, SubscriptionId = device!.Id, NextAttemptAt = due });
        await session.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            scheduled = input.EndsAt != null,
            endsAt = input.EndsAt
        });
    }

    internal UserNotification NewNotification(string category, string key, string title, string body, string url, DateTimeOffset now) => new()
    {
        UserId = session.CurrentUserId,
        Category = category,
        DeduplicationKey = key,
        Title = title,
        Body = body,
        Url = url,
        CreatedAt = now,
        ExpiresAt = now.AddHours(category is "weekly" or "patterns" or "records" ? 72 : 4)
    };
}
