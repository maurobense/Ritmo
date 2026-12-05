using Ritmo;
using Ritmo.Application.Notifications;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class NotificationRulesTests
{
    [Fact]
    public void Routine_fingerprint_ignores_database_collection_order_but_tracks_actual_prescription_changes()
    {
        var first = new Exercise { Name = "Press", Position = 0, Sets = 3, Reps = 10 };
        var second = new Exercise { Name = "Remo", Position = 1, Sets = 3, Reps = 12 };
        var routine = new Routine { Name = "Torso", Exercises = [first, second] };
        var snapshot = new NotificationSnapshot([], [], [], [], [], [], [], [new() { Name = "Rutina", Days = [routine] }], []);
        var original = AutomaticReportBuilder.RoutineFingerprint(snapshot);
        routine.Exercises.Reverse();
        Assert.Equal(original, AutomaticReportBuilder.RoutineFingerprint(snapshot));
        first.Reps = 8;
        Assert.NotEqual(original, AutomaticReportBuilder.RoutineFingerprint(snapshot));
    }

    [Fact]
    public void Spearman_uses_average_tied_ranks_and_rejects_constant_or_missing_data()
    {
        Assert.Equal(new[] { 1d, 2.5, 2.5, 4 }, PatternAnalysis.Ranks([3, 4, 4, 8]));
        Assert.Equal(1, PatternAnalysis.Spearman([1, 2, 2, 3], [5, 6, 6, 7])!.Value, 10);
        Assert.Equal(-1, PatternAnalysis.Spearman([1, 2, 3], [8, 7, 6])!.Value, 10);
        Assert.Null(PatternAnalysis.Spearman([2, 2, 2], [1, 2, 3]));
        Assert.Null(PatternAnalysis.Spearman([1, double.NaN], [2, 3]));
    }

    [Fact]
    public void Automatic_patterns_need_real_overlap_span_variation_and_repeatable_evidence()
    {
        var start = new DateOnly(2026, 10, 1);
        var values = Enumerable.Range(0, 42).Select(i => (double)((i * 17 + i / 3) % 7 + 1)).ToArray();
        var x = Enumerable.Range(0, values.Length).ToDictionary(i => start.AddDays(i), i => values[i]);
        var y = x.ToDictionary(p => p.Key, p => p.Value * .3 + 5);
        var series = new Dictionary<string, MetricSeries> { ["energy"] = new("energy", "Energía", "/7", x), ["sleepHours"] = new("sleepHours", "Sueño", "h", y) };
        var pattern = Assert.Single(PatternAnalysis.Find(series));
        Assert.Equal(42, pattern.Samples);
        Assert.Equal(1, pattern.Rho);
        Assert.True(pattern.AdjustedP <= .05);
        Assert.Equal(PatternAnalysis.Find(series).Single().PValue, pattern.PValue);
        series["energy"] = series["energy"] with
        {
            Points = x.Take(10).ToDictionary(p => p.Key, p => p.Value)
        };
        Assert.Empty(PatternAnalysis.Find(series));
        series["energy"] = series["energy"] with
        {
            Points = x.ToDictionary(p => p.Key.AddDays(80), p => p.Value)
        };
        Assert.Empty(PatternAnalysis.Find(series));
    }

    [Fact]
    public void Two_shared_time_trends_are_not_an_automatic_association_alert()
    {
        var start = new DateOnly(2026, 1, 1);
        var points = Enumerable.Range(0, 40).ToDictionary(i => start.AddDays(i), i => (double)i);
        var series = new Dictionary<string, MetricSeries>
        {
            ["energy"] = new("energy", "Energía", "/7", points),
            ["sleepHours"] = new("sleepHours", "Sueño", "h", points.ToDictionary(p => p.Key, p => p.Value + 10))
        };
        Assert.Empty(PatternAnalysis.Find(series));
    }

    [Fact]
    public void Quiet_hours_wrap_midnight_and_calendar_day_follows_daylight_saving()
    {
        var settings = new NotificationSettings { TimeZone = "America/Montevideo", QuietStart = "22:00", QuietEnd = "08:00" };
        Assert.True(NotificationRules.Quiet(settings, DateTimeOffset.Parse("2026-11-25T02:00:00Z")));
        Assert.False(NotificationRules.Quiet(settings, DateTimeOffset.Parse("2026-11-25T15:00:00Z")));
        settings.TimeZone = "America/New_York";
        var (from, through) = NotificationRules.DayRange(settings, DateTimeOffset.Parse("2026-03-08T16:00:00Z"));
        Assert.Equal(23, (through - from).TotalHours);
    }

    [Fact]
    public void Reports_catch_up_after_restart_but_stale_meal_reminders_do_not()
    {
        var settings = new NotificationSettings { TimeZone = "UTC" };
        var report = NotificationRules.Default(Guid.NewGuid(), NotificationRules.Categories.Single(c => c.Id == "weekly"));
        Assert.Single(NotificationRules.DueSlots(report, settings, DateTimeOffset.Parse("2026-11-25T15:00:00Z")));
        var breakfast = NotificationRules.Default(Guid.NewGuid(), NotificationRules.Categories.Single(c => c.Id == "breakfast"));
        breakfast.Enabled = true;
        Assert.Empty(NotificationRules.DueSlots(breakfast, settings, DateTimeOffset.Parse("2026-11-25T15:00:00Z")));
        Assert.Single(NotificationRules.DueSlots(breakfast, settings, DateTimeOffset.Parse("2026-11-25T09:10:00Z")));
    }

    [Fact]
    public void Weekly_averages_use_recorded_days_and_weight_needs_two_observations()
    {
        var day = new DateOnly(2026, 11, 22);
        var user = Guid.NewGuid();
        var snapshot = new NotificationSnapshot([], [new() { UserId = user, Day = day, Name = "Comida", MealType = "lunch", Quantity = 1,
            ReferenceAmount = 1, Unit = "porción", Nutrition = new(1000, 75, 0, 0) }],
            [new() { UserId = user, Day = day, WeightKg = 80 }], [], [], [], [], [], []);
        var report = AutomaticReportBuilder.Weekly(user, snapshot, day, DateTimeOffset.UtcNow)!;
        using var json = System.Text.Json.JsonDocument.Parse(report.Evidence);
        var metrics = json.RootElement.GetProperty("metrics");
        Assert.Equal(1000, metrics[2].GetProperty("value").GetDecimal());
        Assert.Equal(1, metrics[2].GetProperty("registeredDays").GetInt32());
        Assert.Equal(System.Text.Json.JsonValueKind.Null, metrics[4].GetProperty("value").ValueKind);
    }
}
