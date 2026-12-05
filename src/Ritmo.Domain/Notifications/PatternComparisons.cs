namespace Ritmo;

public sealed record MetricComparison(string FirstKey, string SecondKey, int LagDays);
public sealed record ComparisonCoverage(string FirstKey, string SecondKey, string First, string Second, int LagDays,
    int Samples, int SpanDays, int MissingSamples, int MissingSpanDays, bool Eligible);
public sealed record ObservationGroup(int Days, double FirstAverage, double SecondAverage);
public sealed record DataObservation(string Key, string First, string Second, string FirstUnit, string SecondUnit,
    int LagDays, int Samples, double Cutoff, ObservationGroup Lower, ObservationGroup Higher, IReadOnlyList<PatternPair> Evidence);

/// <summary>Explore independent recorded measures, excluding relationships built into the app's formulas.</summary>
public static class PatternComparisons
{
    public static string Family(string key) => key switch
    {
        "calories" or "protein" or "carbs" or "fat" or "calories7d" => "nutrition",
        "steps" or "steps7d" => "steps",
        "training" or "strengthMinutes" or "cardioMinutes" or "reportedCalories" or "reportedMet" or "completedSets" or "trainingEffort" => "activity",
        "weight" or "weightChange7d" => "weight",
        "water" => "water",
        _ when key.StartsWith("exercise:", StringComparison.Ordinal) => "exercise",
        _ when key.StartsWith("cardio:", StringComparison.Ordinal) => "cardio",
        _ => "wellness"
    };

    public static IEnumerable<MetricComparison> Candidates(IReadOnlyDictionary<string, MetricSeries> series)
    {
        var priority = new[] { "steps", "sleepHours", "training", "water", "protein", "calories" };
        var keys = series.Where(p => p.Value.Points.Count > 0).Select(p => p.Key)
            .OrderBy(k => Array.IndexOf(priority, k) is var index && index >= 0 ? index : 100).ThenBy(k => k, StringComparer.Ordinal).ToArray();
        for (var i = 0; i < keys.Length; i++)
            for (var j = i + 1; j < keys.Length; j++)
            {
                var a = keys[i];
                var b = keys[j];
                if (Coupled(a, b))
                    continue;
                yield return new(a, b, 0);
                if (CanLead(a, b))
                    yield return new(a, b, 1);
                if (CanLead(b, a))
                    yield return new(b, a, 1);
                if (Family(a) == "activity" && Family(b) == "wellness")
                    yield return new(a, b, 2);
                if (Family(b) == "activity" && Family(a) == "wellness")
                    yield return new(b, a, 2);
            }
    }

    private static bool Coupled(string a, string b)
    {
        var fa = Family(a);
        var fb = Family(b);
        if (fa == fb && fa is "nutrition" or "activity" or "weight" or "steps")
            return true;
        // Loads in kg and plates of the same exercise remain separate; cardio measures of the same activity are related.
        if (fa == "exercise" && fb == "exercise" && a[..a.LastIndexOf(':')] == b[..b.LastIndexOf(':')])
            return true;
        if (fa == "cardio" && fb == "cardio" && a[..a.LastIndexOf(':')] == b[..b.LastIndexOf(':')])
            return true;
        return false;
    }

    private static bool CanLead(string a, string b)
    {
        var first = Family(a);
        var second = Family(b);
        return second is "wellness" or "exercise" or "cardio"
            || b == "weightChange7d"
            || (first is "steps" or "wellness" && second is "nutrition" or "steps" or "water");
    }

    public static PatternPair[] Pairs(IReadOnlyDictionary<string, MetricSeries> series, MetricComparison comparison)
    {
        var first = series[comparison.FirstKey];
        var second = series[comparison.SecondKey];
        var pairs = first.Points.OrderBy(p => p.Key).Where(p => second.Points.ContainsKey(p.Key.AddDays(comparison.LagDays)))
            .Select(p => new PatternPair(p.Key, p.Key.AddDays(comparison.LagDays), p.Value, second.Points[p.Key.AddDays(comparison.LagDays)])).ToArray();
        if (!comparison.FirstKey.EndsWith("7d", StringComparison.Ordinal) && !comparison.SecondKey.EndsWith("7d", StringComparison.Ordinal))
            return pairs;
        // Adjacent rolling windows share six days: do not count them as separate weekly evidence.
        var separateWeeks = new List<PatternPair>();
        foreach (var pair in pairs)
            if (separateWeeks.Count == 0 || pair.Day.DayNumber - separateWeeks[^1].Day.DayNumber >= 7)
                separateWeeks.Add(pair);
        return separateWeeks.ToArray();
    }

    public static ComparisonCoverage[] Coverage(IReadOnlyDictionary<string, MetricSeries> series) => Candidates(series).Select(c =>
    {
        var pairs = Pairs(series, c);
        var span = pairs.Length == 0 ? 0 : pairs[^1].Day.DayNumber - pairs[0].Day.DayNumber;
        var eligible = pairs.Length >= PatternAnalysis.MinimumSamples && span >= 21
            && pairs.Select(p => p.First).Distinct().Count() >= 4 && pairs.Select(p => p.Second).Distinct().Count() >= 4;
        return new ComparisonCoverage(c.FirstKey, c.SecondKey, series[c.FirstKey].Label, series[c.SecondKey].Label, c.LagDays,
            pairs.Length, span, Math.Max(0, PatternAnalysis.MinimumSamples - pairs.Length), Math.Max(0, 21 - span), eligible);
    }).Where(c => c.Samples > 0).ToArray();

    public static string PairIdentity(string first, string second) => string.CompareOrdinal(first, second) < 0 ? first + "|" + second : second + "|" + first;

    // Descriptive comparisons are chosen by topic and coverage, never by the largest observed effect or p-value.
    public static DataObservation[] Observations(IReadOnlyDictionary<string, MetricSeries> series, int limit = 6)
    {
        var result = new List<(int Priority, DataObservation Observation)>();
        foreach (var c in Candidates(series))
        {
            if (series[c.FirstKey].Points.Count < 6 || series[c.SecondKey].Points.Count < 6)
                continue;
            var pairs = Pairs(series, c);
            if (pairs.Length < 6)
                continue;
            var ordered = pairs.Select(p => p.First).Order().ToArray();
            var cutoffs = ordered.Distinct().Where(v => ordered.Count(x => x <= v) >= 3 && ordered.Count(x => x > v) >= 3).ToArray();
            if (cutoffs.Length == 0)
                continue;
            var cutoff = cutoffs.MinBy(v => Math.Abs(ordered.Count(x => x <= v) - ordered.Length / 2d));
            var lower = pairs.Where(p => p.First <= cutoff).ToArray();
            var higher = pairs.Where(p => p.First > cutoff).ToArray();
            ObservationGroup Group(PatternPair[] points) => new(points.Length, Math.Round(points.Average(p => p.First), 2), Math.Round(points.Average(p => p.Second), 2));
            var observation = new DataObservation($"{c.FirstKey}|{c.SecondKey}|{c.LagDays}", series[c.FirstKey].Label, series[c.SecondKey].Label,
                series[c.FirstKey].Unit, series[c.SecondKey].Unit, c.LagDays, pairs.Length, cutoff, Group(lower), Group(higher), pairs);
            var priority = c.FirstKey == "steps" && c.SecondKey == "calories" && c.LagDays == 0 ? 0
                : c.FirstKey == "sleepHours" && c.SecondKey == "energy" && c.LagDays == 0 ? 1
                : c.FirstKey == "steps" && c.SecondKey == "energy" && c.LagDays == 0 ? 2
                : c.FirstKey == "training" && c.SecondKey == "fatigue" && c.LagDays == 1 ? 3
                : c.FirstKey == "water" && c.SecondKey == "energy" && c.LagDays == 0 ? 4
                : c.FirstKey == "protein" && c.SecondKey == "recovery" && c.LagDays == 1 ? 5 : 10 + c.LagDays;
            result.Add((priority, observation));
        }
        return result.OrderBy(p => p.Priority).ThenByDescending(p => p.Observation.Samples).ThenBy(p => p.Observation.Key, StringComparer.Ordinal)
            .DistinctBy(p => PairIdentity(p.Observation.Key.Split('|')[0], p.Observation.Key.Split('|')[1]))
            .Take(limit).Select(p => p.Observation).ToArray();
    }
}
