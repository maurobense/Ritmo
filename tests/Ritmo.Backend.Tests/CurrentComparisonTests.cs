using System.Text.Json;
using Ritmo;
using Ritmo.Application.Abstractions.Persistence;
using Ritmo.Application.Notifications;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class CurrentComparisonTests
{
    private static readonly DateOnly Through = new(2026, 11, 30);
    private static readonly DateTimeOffset Now = DateTimeOffset.Parse("2026-12-01T15:00:00Z");
    private static NotificationSnapshot Snapshot(int days) => new([], [], [], Enumerable.Range(0, days)
        .Select(i => new WellnessEntry { Day = Through.AddDays(i - 9), SleepHours = 6 + i % 3, Energy = i % 7 + 1 }).ToList(), [], [], [], [], []);

    [Fact]
    public void Current_projection_updates_without_mutating_archives_and_excludes_today()
    {
        var first = CurrentComparisons.Build(Snapshot(9), Through, Now);
        var saved = AutomaticReportBuilder.Observation(Guid.NewGuid(), first.Comparisons.Single().Observation, Through.AddDays(-1), Now.AddDays(-1));
        var evidence = saved.Evidence;
        var updated = CurrentComparisons.Build(Snapshot(12), Through, Now);
        var comparison = Assert.Single(updated.Comparisons);
        Assert.Equal(10, comparison.Observation.Samples);
        Assert.Equal(9, first.Comparisons.Single().Observation.Samples);
        Assert.Equal(first.Comparisons.Single().Id, comparison.Id);
        Assert.Equal(Through, updated.Through);
        Assert.Equal(Through, comparison.Through);
        Assert.All(comparison.Observation.Evidence, p => Assert.True(p.Day <= Through && p.OtherDay <= Through));
        Assert.Equal(Through.AddDays(-1), saved.Through);
        Assert.Equal(evidence, saved.Evidence);
    }

    [Fact]
    public void Missing_pairs_and_sparse_metrics_never_become_zero_or_fictional_comparisons()
    {
        var snapshot = Snapshot(10);
        snapshot.Wellness[^1].Energy = null;
        var result = CurrentComparisons.Build(snapshot, Through, Now);
        var comparison = Assert.Single(result.Comparisons);
        Assert.Equal(9, comparison.Observation.Samples);
        Assert.Equal(Through.AddDays(-1), comparison.Through); // Scan cutoff and last actual pair are distinct.
        snapshot.Wellness.ForEach(w => w.Energy = null);
        Assert.Empty(CurrentComparisons.Build(snapshot, Through, Now).Comparisons);
    }

    [Fact]
    public void Old_dates_outside_the_rolling_window_are_not_reused_as_current_evidence()
    {
        var snapshot = Snapshot(10);
        snapshot.Wellness.ForEach(w => w.Day = w.Day.AddDays(-91));
        Assert.Empty(CurrentComparisons.Build(snapshot, Through, Now).Comparisons);
    }

    [Fact]
    public async Task Reads_use_the_accounts_local_yesterday_without_saving_or_notifying_and_keep_old_client_contract()
    {
        var archive = AutomaticReportBuilder.Observation(Guid.NewGuid(), CurrentComparisons.Build(Snapshot(9), Through, Now).Comparisons.Single().Observation, Through.AddDays(-1), Now);
        var repository = StubProxy.For<INotificationRepository>((method, arguments) => method.Name switch
        {
            nameof(INotificationRepository.Settings) => Task.FromResult<NotificationSettings?>(new() { TimeZone = "America/Montevideo" }),
            nameof(INotificationRepository.Snapshot) => GetSnapshot((DateOnly)arguments![0]!),
            nameof(INotificationRepository.Reports) => Task.FromResult(new List<AutomaticReport> { archive }),
            _ => throw new InvalidOperationException("Unexpected read side effect: " + method.Name)
        });
        Task<NotificationSnapshot> GetSnapshot(DateOnly through)
        {
            Assert.Equal(new DateOnly(2026, 11, 29), through); // Dec 1 02:00 UTC is still Nov 30 locally.
            return Task.FromResult(Snapshot(10));
        }
        var session = StubProxy.For<IRitmoSession>((method, _) => throw new InvalidOperationException("Read attempted a write: " + method.Name));
        var sender = StubProxy.For<IPushSender>((method, _) => throw new InvalidOperationException("Read attempted a push: " + method.Name));
        var useCases = new NotificationUseCases(session, repository, sender, new FixedClock());
        var json = JsonSerializer.SerializeToElement((await useCases.Reports(default, true)).Value, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.Equal("2026-11-29", json.GetProperty("current").GetProperty("through").GetString());
        Assert.Single(json.GetProperty("reports").EnumerateArray());
        var legacy = JsonSerializer.SerializeToElement((await useCases.Reports(default)).Value, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.Equal(JsonValueKind.Null, legacy.GetProperty("current").ValueKind);
        Assert.Empty(legacy.GetProperty("reports").EnumerateArray());
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => DateTimeOffset.Parse("2026-12-01T02:00:00Z");
    }

    private static PatternFinding Finding(int count = 12, double rho = .7, int lag = 0) => new("sleepHours|energy|" + lag,
        "Sueño", "Energía", "h", "/7", lag, count, rho, .001, .01,
        Enumerable.Range(0, count).Select(i => new PatternPair(Through.AddDays(i - 20), Through.AddDays(i - 20 + lag), i % 3 + 6, i % 7 + 1)).ToArray());

    [Fact]
    public void Alerts_require_new_evidence_and_a_material_change_not_an_expired_cooldown()
    {
        var previous = AutomaticReportBuilder.Pattern(Guid.NewGuid(), Finding(), Through.AddDays(-9), Now.AddDays(-40));
        Assert.True(ReportNovelty.ShouldPublish(Finding(), []));
        Assert.False(ReportNovelty.ShouldPublish(Finding(), [previous]));
        Assert.False(ReportNovelty.ShouldPublish(Finding(18, .72), [previous]));
        Assert.False(ReportNovelty.ShouldPublish(Finding(14, -.8), [previous]));
        Assert.False(ReportNovelty.ShouldPublish(Finding(12, .7, 1), [previous]));
        Assert.True(ReportNovelty.ShouldPublish(Finding(18, -.8), [previous]));
        Assert.True(ReportNovelty.ShouldPublish(Finding(18, .95), [previous]));
        Assert.True(ReportNovelty.ShouldPublish(Finding(18, .7, 1), [previous]));
        previous.Evidence = "{}";
        Assert.False(ReportNovelty.ShouldPublish(Finding(18, .95), [previous]));
    }
}
