using System.Globalization;
using System.Text.Json;

namespace Ritmo.Application.Notifications;

public sealed class NotificationJobs(IRitmoSession session, INotificationRepository repository, NotificationUseCases useCases, IPushSender sender, TimeProvider clock)
{
    private static readonly CultureInfo Spanish = CultureInfo.GetCultureInfo("es-UY");
    private static string Number(decimal value) => value.ToString("0.#", Spanish);

    public async Task Evaluate(CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        await using var tx = await session.BeginTransactionAsync(System.Data.IsolationLevel.ReadCommitted, ct);
        await session.AcquireAccountLockAsync(ct);
        var (settings, preferences) = await useCases.Ensure(ct);
        if (settings.NextScanAt > now)
        {
            await tx.CommitAsync(ct);
            return;
        }
        var local = NotificationRules.Local(settings, now);
        var day = DateOnly.FromDateTime(local.DateTime);
        var snapshot = await repository.Snapshot(day, ct);
        var devices = (await repository.Devices(ct)).Where(d => d.Enabled && (d.ExpiresAt == null || d.ExpiresAt > now)).ToArray();
        var firstScan = settings.LastEvaluatedAt is null;
        var reports = await repository.Reports(ct);
        foreach (var preference in preferences.Where(p => p.Enabled))
            foreach (var slot in NotificationRules.DueSlots(preference, settings, now))
            {
                var key = $"reminder:{preference.Category}:{day:yyyy-MM-dd}:{slot}";
                if (preference.Category == "inactivity")
                    key = $"inactivity:{day.AddDays(-((int)day.DayOfWeek + 6) % 7):yyyy-MM-dd}";
                if (preference.Category == "weekly")
                {
                    var monday = day.AddDays(-((int)day.DayOfWeek + 6) % 7);
                    var report = AutomaticReportBuilder.Weekly(session.CurrentUserId, snapshot, monday.AddDays(-1), now);
                    if (report is not null && reports.All(r => r.ReportKey != report.ReportKey))
                    {
                        session.Add(report);
                        await Emit(preference, report.ReportKey, report.Title, report.Summary, $"#progreso/reportes/{report.Id}", report.Id);
                    }
                }
                else if (preference.Category == "patterns")
                {
                    // Once per ISO-like week, even when a user selects several weekdays or slots.
                    var monday = day.AddDays(-((int)day.DayOfWeek + 6) % 7);
                    var scanKey = $"pattern-scan:v2:{monday:yyyy-MM-dd}";
                    if (!await repository.Exists(scanKey, ct))
                    {
                        var series = AutomaticReportBuilder.Series(snapshot, day.AddDays(-1));
                        var findings = PatternAnalysis.Find(series);
                        foreach (var finding in findings)
                        {
                            if (!ReportNovelty.ShouldPublish(finding, reports))
                                continue;
                            var report = AutomaticReportBuilder.Pattern(session.CurrentUserId, finding, day.AddDays(-1), now);
                            session.Add(report);
                            await Emit(preference, report.ReportKey, report.Title, report.Summary, $"#progreso/reportes/{report.Id}", report.Id);
                        }
                        var observations = PatternComparisons.Observations(series, int.MaxValue);
                        var added = new List<AutomaticReport>();
                        foreach (var observation in observations)
                        {
                            var observationKeys = observation.Key.Split('|');
                            if (findings.Any(f => PatternComparisons.PairIdentity(f.Key.Split('|')[0], f.Key.Split('|')[1])
                                == PatternComparisons.PairIdentity(observationKeys[0], observationKeys[1])))
                                continue;
                            var report = AutomaticReportBuilder.Observation(session.CurrentUserId, observation, day.AddDays(-1), now);
                            var prefix = report.ReportKey[..report.ReportKey.LastIndexOf(':')];
                            // Initial observations are archived once. Their current values are projected on every reports read.
                            if (reports.Any(r => r.ReportKey.StartsWith(prefix + ":", StringComparison.Ordinal)))
                                continue;
                            session.Add(report);
                            added.Add(report);
                            if (added.Count == 6)
                                break;
                        }
                        if (added.Count > 0)
                            await Emit(preference, $"observation-summary:v2:{monday:yyyy-MM-dd}", "Nuevas comparaciones de tus registros",
                                $"Hay {added.Count} primeras observaciones para explorar. Muestran lo registrado, sin afirmar que exista un patrón confirmado.", "#progreso/reportes");
                        // An invisible receipt prevents repeated scans without generating a 'no pattern' alert.
                        var receipt = useCases.NewNotification("receipt", scanKey, "Revisión automática", "", "#progreso/reportes", now);
                        receipt.Hidden = true;
                        receipt.ReadAt = now;
                        session.Add(receipt);
                    }
                }
                else if (preference.Category is not ("records" or "routines" or "milestones"))
                {
                    var reminder = Reminder(preference.Category, snapshot, day);
                    if (reminder is not null)
                        await Emit(preference, key, reminder.Value.Title, reminder.Value.Body, reminder.Value.Url);
                }
            }
        if (!firstScan)
        {
            var recordPreference = preferences.Single(p => p.Category == "records");
            if (recordPreference.Enabled)
                foreach (var group in AutomaticReportBuilder.Loads(snapshot).GroupBy(p => p.Key))
                {
                    var latest = group.OrderBy(p => p.Day).Last();
                    var previous = group.Where(p => p.Day < latest.Day).ToArray();
                    if (latest.Day < day.AddDays(-1) || previous.Length == 0 || latest.Value <= previous.Max(p => p.Value))
                        continue;
                    await Emit(recordPreference, $"record:{NotificationUseCases.Hash(latest.Key)}:{latest.Day:yyyy-MM-dd}:{latest.Value.ToString(CultureInfo.InvariantCulture)}",
                        "Una nueva mejor carga registrada", $"{latest.Label}: {Number(latest.Value)} {latest.Unit}, por encima de tus registros anteriores del mismo ejercicio y unidad.", "#progreso");
                }
            var routinePreference = preferences.Single(p => p.Category == "routines");
            var fingerprint = AutomaticReportBuilder.RoutineFingerprint(snapshot);
            if (routinePreference.Enabled && settings.RoutineFingerprint is not null && settings.RoutineFingerprint != fingerprint)
                await Emit(routinePreference, "routine:" + fingerprint, "Tu rutina se actualizó", "Ya podés revisar los días y ejercicios de tu rutina activa.", "#entrenamiento/rutinas");
        }
        settings.RoutineFingerprint = AutomaticReportBuilder.RoutineFingerprint(snapshot);
        var milestonePreference = preferences.Single(p => p.Category == "milestones");
        if (!firstScan && milestonePreference.Enabled && snapshot.Weights.Count >= 2 && snapshot.Goals.FirstOrDefault() is { } goal && goal.Mode is "lose" or "gain")
        {
            var first = snapshot.Weights[0];
            var last = snapshot.Weights[^1];
            var change = (last.WeightKg - first.WeightKg) * (goal.Mode == "lose" ? -1 : 1);
            if (last.Day >= day.AddDays(-1))
                foreach (var amount in new[] { 1, 5, 10, 15, 20 }.Where(n => change >= n).OrderDescending().Take(1))
                    await Emit(milestonePreference, $"weight:{first.Day:yyyy-MM-dd}:{goal.Mode}:{amount}", "Un hito en tus registros de peso",
                        $"El cambio desde tu primer pesaje alcanzó {amount} kg en la dirección del objetivo que configuraste. Mirá tu evolución completa.", "#progreso");
        }
        settings.LastEvaluatedAt = now;
        settings.NextScanAt = now.AddMinutes(5);
        await session.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        async Task Emit(NotificationPreference preference, string key, string title, string body, string url, Guid? reportId = null)
        {
            if (await repository.Exists(key, ct) || session.Tracked<UserNotification>().Any(n => n.DeduplicationKey == key))
                return;
            var row = useCases.NewNotification(preference.Category, key, title, body, url, now);
            row.ReportId = reportId;
            session.Add(row);
            // Only devices already subscribed at creation receive this event. Never replay history on a new device.
            if (settings.PushEnabled && preference.PushEnabled && sender.Configuration.Configured)
                foreach (var device in devices)
                    session.Add(new NotificationDelivery
                    {
                        UserId = session.CurrentUserId,
                        NotificationId = row.Id,
                        SubscriptionId = device.Id,
                        NextAttemptAt = now
                    });
        }
    }

    internal static (string Title, string Body, string Url)? Reminder(string category, NotificationSnapshot data, DateOnly day)
    {
        var meals = data.Meals.Where(m => m.Day == day).ToArray();
        var sessions = data.Workouts.Where(w => w.Day == day).ToArray();
        var wellness = data.Wellness.FirstOrDefault(w => w.Day == day);
        var goal = data.Goals.FirstOrDefault(g => g.Day <= day);
        var lastWeight = data.Weights.LastOrDefault(w => w.Day <= day);
        if (category == "training" && sessions.Length == 0)
        {
            var routine = data.Plans.SelectMany(p => p.Days).FirstOrDefault(d => d.Weekday == ((int)day.DayOfWeek == 0 ? 7 : (int)day.DayOfWeek));
            if (routine is not null)
                return ("Tu entrenamiento de hoy", $"Hoy tenés {routine.Name} en tu rutina. Abrí Ritmo cuando quieras empezar.", "#entrenamiento");
            return ("Un momento para entrenar", "Si hoy pensás entrenar, tenés tu registro de sesiones listo en Ritmo.", "#entrenamiento");
        }
        if (category == "inactivity" && data.Workouts.Count > 0 && data.Workouts.Max(w => w.Day) <= day.AddDays(-7))
            return ("Tu rutina te espera", "Si querés retomar, tenés tu rutina y tus registros a mano.", "#entrenamiento");
        var moments = new Dictionary<string, string> { ["breakfast"] = "desayuno", ["lunch"] = "almuerzo", ["snack"] = "merienda", ["dinner"] = "cena" };
        if (moments.TryGetValue(category, out var moment) && meals.All(m => m.MealType != category))
            return ("Un momento para tu diario", $"Todavía no hay un registro de {moment} hoy. Podés agregarlo cuando quieras.", "#nutricion");
        if (category == "foodlog" && meals.Length == 0)
            return ("Tu diario de hoy", "Todavía no registraste comidas hoy.", "#nutricion");
        if (category == "protein" && goal is not null && meals.Length > 0)
        {
            var stepEntry = data.Steps.FirstOrDefault(s => s.Day == day);
            var cardioSteps = sessions.Sum(w => Energy.EstimatedCardioSteps(w.CardioActivity, w.Minutes));
            var walkingSteps = Math.Max(0, (stepEntry?.TotalSteps ?? 0) - Math.Max(stepEntry?.WorkoutSteps ?? 0, cardioSteps));
            var stepCalories = Energy.WalkingCalories(walkingSteps, lastWeight?.WeightKg ?? goal.WeightKg);
            var budget = goal.BaseCalories + Energy.CreditedCalories(sessions.Sum(w => w.Calories), goal.ExerciseCredit)
                + Energy.CreditedCalories(stepCalories, goal.StepCredit);
            var proteinTarget = MacroPlan.ForGoal(goal, budget)?.Protein ?? 0;
            if (proteinTarget > meals.Sum(m => m.Total.Protein))
                return ("Proteínas en tu diario", $"Tus registros están a {Number(proteinTarget - meals.Sum(m => m.Total.Protein))} g del objetivo diario ajustado de proteína.", "#nutricion");
        }
        if (category == "calories" && goal is not null && meals.Length > 0)
            return ("Tu balance registrado", $"Registraste {Number(meals.Sum(m => m.Total.Calories))} kcal. Tu meta base de hoy es {goal.BaseCalories} kcal; revisá los ajustes por actividad en Ritmo.", "#inicio");
        if (category == "weight" && (lastWeight is null || lastWeight.Day <= day.AddDays(-7)))
            return ("Tu próximo pesaje", lastWeight is null ? "Podés empezar tu historial de peso cuando quieras." : "Pasaron al menos siete días desde tu último pesaje registrado.", "#progreso");
        if (category == "wellness" && wellness is null)
            return ("¿Cómo estuvo tu día?", "Tu check-in de bienestar está listo para completar.", "#wellness");
        if (category == "sleep" && wellness?.SleepHours is null)
            return ("Un momento para tu descanso", "Podés registrar cómo dormiste en tu check-in de bienestar.", "#wellness");
        if (category == "water")
        {
            var water = data.Water.FirstOrDefault(w => w.Day == day);
            var waterGoal = data.WaterGoals?.FirstOrDefault(g => g.Day <= day) ?? new WaterGoal();
            var cardioSteps = sessions.Sum(w => Energy.EstimatedCardioSteps(w.CardioActivity, w.Minutes));
            var steps = Math.Max(0, (data.Steps.FirstOrDefault(s => s.Day == day)?.TotalSteps ?? 0) - cardioSteps);
            var target = waterGoal.Calculate(sessions.Sum(w => w.Minutes), steps).TotalMl;
            if (water is null || water.TotalMl < target)
                return ("Un momento para el agua", "Si tomaste agua, podés sumarla a tu registro de hoy.", "#nutricion/agua");
        }
        return null;
    }

    public async Task Deliver(CancellationToken ct)
    {
        var lease = Guid.NewGuid();
        if (!await repository.ClaimDispatch(lease, clock.GetUtcNow(), ct))
            return;
        try
        {
            await DeliverClaimed(ct);
        }
        finally { await repository.ReleaseDispatch(lease, CancellationToken.None); }
    }

    private async Task DeliverClaimed(CancellationToken ct)
    {
        var settings = await repository.Settings(ct);
        if (settings is null)
            return;
        var now = clock.GetUtcNow();
        var preferences = await repository.Preferences(ct);
        var devices = await repository.Devices(ct);
        var account = await session.Accounts.FindInitializedAccountAsync(ct, session.CurrentUserId);
        if (account is null)
            return;
        foreach (var delivery in await repository.DueDeliveries(now, ct))
        {
            if (!await repository.Claim(delivery.Id, Guid.NewGuid(), now, ct))
                continue;
            var row = await repository.Find(delivery.NotificationId, ct);
            var device = devices.FirstOrDefault(d => d.Id == delivery.SubscriptionId);
            var preference = preferences.FirstOrDefault(p => p.Category == row?.Category);
            var test = row?.Category == "test";
            var rest = row?.Category == "rest";
            if (row is null || row.Hidden || row.ExpiresAt <= now || device is null || !device.Enabled || device.ExpiresAt <= now
                || device.PasswordVersion != AccountUseCases.PasswordVersion(account.PasswordHash!)
                || !test && !settings.PushEnabled || (!test && !rest && (preference is null || !preference.Enabled || !preference.PushEnabled)) || !sender.Configuration.Configured)
            {
                delivery.State = "cancelled";
                await Save();
                continue;
            }
            // Rest alerts are explicitly requested during a workout, not daily reminders.
            if (!test && !rest && NotificationRules.Quiet(settings, now))
            {
                delivery.NextAttemptAt = now.AddMinutes(15);
                await Save();
                continue;
            }
            var local = NotificationRules.Local(settings, now);
            var (midnight, tomorrow) = NotificationRules.DayRange(settings, now);
            // All devices may receive the same event; the daily limit counts distinct events.
            var history = await repository.DeliveryHistory(ct);
            var sameAlreadySent = history.Any(d => d.NotificationId == delivery.NotificationId && d.SentAt >= midnight);
            if (!test && !rest && !sameAlreadySent && await repository.SentToday(midnight, tomorrow, ct) >= settings.MaxDailyPush)
            {
                delivery.State = "limited";
                await Save();
                continue;
            }
            if (!test && ReminderCategory(row.Category) && Reminder(row.Category, await repository.Snapshot(DateOnly.FromDateTime(local.DateTime), ct), DateOnly.FromDateTime(local.DateTime)) is null)
            {
                delivery.State = "cancelled";
                await Save();
                continue;
            }
            var payload = new
            {
                id = row.Id,
                account = session.CurrentUserId,
                title = test || rest || settings.SensitivePreview ? row.Title : "Ritmo",
                body = test || rest || settings.SensitivePreview ? row.Body : "Tenés una novedad en tu diario. Abrí Ritmo para verla.",
                url = settings.SensitivePreview || test || rest ? row.Url : "#notificaciones",
                rest = rest ? RestPayload(row) : null,
                unread = await repository.Unread(ct)
            };
            delivery.Attempts++;
            var result = await sender.Send(device, payload, ct);
            delivery.StatusCode = result.StatusCode;
            if (result.Success)
            {
                delivery.State = "sent";
                delivery.SentAt = now;
            }
            else if (result.Expired)
            {
                device.Enabled = false;
                delivery.State = "expired";
            }
            else if (rest || delivery.Attempts >= 4 || result.StatusCode is 400 or 401 or 403 or 413)
                delivery.State = "failed";
            else
                delivery.NextAttemptAt = now.AddSeconds(Math.Clamp(result.RetryAfterSeconds ?? (int)Math.Pow(2, delivery.Attempts) * 60, 60, 3600));
            await Save();
            async Task Save()
            {
                delivery.LeaseUntil = null;
                await session.SaveChangesAsync(ct);
            }
        }
    }

    private static object RestPayload(UserNotification row)
    {
        var parts = row.DeduplicationKey.Split(':');
        return new
        {
            workoutId = parts[2],
            revision = long.Parse(parts[3], CultureInfo.InvariantCulture),
            expiresAt = row.ExpiresAt.ToUnixTimeMilliseconds()
        };
    }

    private static bool ReminderCategory(string category) => category is "training" or "inactivity" or "breakfast" or "lunch" or "snack" or "dinner" or "foodlog" or "protein" or "calories" or "weight" or "water" or "wellness" or "sleep";
}
