using Ritmo;
using Ritmo.Application.Notifications;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class PatternComparisonTests
{
    [Fact]
    public void Overlapping_weekly_windows_do_not_multiply_the_number_of_independent_observations()
    {
        var series = new Dictionary<string, MetricSeries> { ["steps7d"] = Metric("steps7d", 42), ["weightChange7d"] = Metric("weightChange7d", 42) };
        var pairs = PatternComparisons.Pairs(series, new("steps7d", "weightChange7d", 0));
        Assert.Equal(6, pairs.Length);
        Assert.All(pairs.Zip(pairs.Skip(1)), pair => Assert.True(pair.Second.Day.DayNumber - pair.First.Day.DayNumber >= 7));
        Assert.Empty(PatternAnalysis.Find(series));
    }
    private static MetricSeries Metric(string key, int count = 30) => new(key, key, "u", Enumerable.Range(0, count)
        .ToDictionary(i => new DateOnly(2026, 10, 1).AddDays(i), i => (double)((i * 17 + i / 3) % 7 + 1)));

    [Fact]
    public void Discovery_includes_steps_food_and_every_exercise_but_excludes_formula_coupling()
    {
        var keys = new[] { "steps", "calories", "protein", "carbs", "sleepHours", "energy", "training", "strengthMinutes" }
            .Concat(Enumerable.Range(0, 15).Select(i => $"exercise:lift-{i}:kg")).Append("exercise:lift-0:placas");
        var series = keys.ToDictionary(k => k, k => Metric(k));
        var candidates = PatternComparisons.Candidates(series).ToArray();
        Assert.Contains(new MetricComparison("steps", "calories", 0), candidates);
        Assert.Contains(new MetricComparison("steps", "calories", 1), candidates);
        Assert.Contains(candidates, c => c.FirstKey == "exercise:lift-14:kg" || c.SecondKey == "exercise:lift-14:kg");
        Assert.DoesNotContain(candidates, c => c.FirstKey is "protein" or "carbs" && c.SecondKey is "protein" or "carbs");
        Assert.DoesNotContain(candidates, c => c.FirstKey == "training" && c.SecondKey == "strengthMinutes");
        Assert.DoesNotContain(candidates, c => c.FirstKey == "exercise:lift-0:kg" && c.SecondKey == "exercise:lift-0:placas");
        Assert.Contains(candidates, c => c.FirstKey == "training" && c.SecondKey == "energy" && c.LagDays == 2);
    }

    [Fact]
    public void Initial_observations_use_real_dates_and_groups_without_claiming_a_statistical_pattern()
    {
        var steps = Metric("steps", 8) with
        {
            Points = Enumerable.Range(0, 8).ToDictionary(i => new DateOnly(2026, 11, 1).AddDays(i), i => (double)(i + 1) * 1000)
        };
        var calories = Metric("calories", 6) with
        {
            Points = Enumerable.Range(0, 6).ToDictionary(i => new DateOnly(2026, 11, 1).AddDays(i), i => i < 3 ? 1800d : 2100d)
        };
        var series = new Dictionary<string, MetricSeries> { ["steps"] = steps, ["calories"] = calories };
        var observation = Assert.Single(PatternComparisons.Observations(series));
        Assert.Equal(6, observation.Samples);
        Assert.Equal(3, observation.Lower.Days);
        Assert.Equal(3, observation.Higher.Days);
        Assert.Equal(1800, observation.Lower.SecondAverage);
        Assert.Equal(2100, observation.Higher.SecondAverage);
        Assert.Empty(PatternAnalysis.Find(series));
        var report = AutomaticReportBuilder.Observation(Guid.NewGuid(), observation, new DateOnly(2026, 11, 24), DateTimeOffset.UtcNow);
        Assert.Equal("observation", report.Kind);
        Assert.Contains("no un patrón confirmado", report.Summary);
        Assert.DoesNotContain("finding", report.Evidence);
        series["calories"] = calories with
        {
            Points = calories.Points.Take(5).ToDictionary(p => p.Key, p => p.Value)
        };
        Assert.Empty(PatternComparisons.Observations(series));
    }

    [Fact]
    public void Full_snapshot_exposes_all_loads_and_new_metrics_without_filling_missing_days()
    {
        var day = new DateOnly(2026, 11, 24);
        var exercises = Enumerable.Range(0, 12).Select(i => new Exercise { Name = $"Ejercicio {i}", RoutineExerciseId = Guid.NewGuid(), LoadKg = i + 5, Sets = 3, Reps = 10 }).ToList();
        var snapshot = new NotificationSnapshot([new() { Day = day, Name = "Fuerza", Minutes = 60, Exercises = exercises }],
            [new() { Day = day, Name = "Almuerzo", MealType = "lunch", Quantity = 1, ReferenceAmount = 1, Unit = "porción", Nutrition = new(600, 40, 55, 24) }],
            [new() { Day = day.AddDays(-7), WeightKg = 90 }, new() { Day = day, WeightKg = 89 }],
            [new() { Day = day, Energy = 4, Soreness = 3, Motivation = 6, BorgCr10 = 8 }], [], [new() { Day = day, TotalSteps = 8000 }], [], [], []);
        var series = AutomaticReportBuilder.Series(snapshot, day);
        Assert.Equal(12, series.Keys.Count(k => k.StartsWith("exercise:")));
        Assert.Equal(8000, series["steps"].Points[day]);
        Assert.Equal(600, series["calories"].Points[day]);
        Assert.Equal(55, series["carbs"].Points[day]);
        Assert.Equal(24, series["fat"].Points[day]);
        Assert.Equal(8, series["borg"].Points[day]);
        Assert.Equal(-1, series["weightChange7d"].Points[day]);
        Assert.Empty(series["steps7d"].Points);
        Assert.Empty(series["completedSets"].Points); // No invented completed sets from the planned prescription.
        Assert.DoesNotContain("creditedCalories", series.Keys);
    }

    [Fact]
    public void Many_eligible_comparisons_keep_multiple_testing_correction_and_deduplicate_lags()
    {
        var steps = Metric("steps", 42);
        var series = new Dictionary<string, MetricSeries>
        {
            ["steps"] = steps,
            ["calories"] = new("calories", "Comidas", "kcal", steps.Points.ToDictionary(p => p.Key, p => p.Value * 100 + 1000))
        };
        var random = new Random(8191);
        for (var i = 0; i < 6; i++)
            series[$"noise{i}"] = new($"noise{i}", "Otro registro", "u", steps.Points.Keys.ToDictionary(d => d, _ => random.NextDouble()));
        var findings = PatternAnalysis.Find(series);
        Assert.Contains(findings, f => f.Key.StartsWith("steps|calories|", StringComparison.Ordinal) && f.AdjustedP <= .05);
        Assert.Equal(findings.Count, findings.Select(f => PatternComparisons.PairIdentity(f.Key.Split('|')[0], f.Key.Split('|')[1])).Distinct().Count());
        Assert.True(findings.Count <= PatternAnalysis.MaximumFindings);
    }
}
