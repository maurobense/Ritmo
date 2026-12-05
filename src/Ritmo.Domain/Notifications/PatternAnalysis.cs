namespace Ritmo;

public sealed record MetricSeries(string Key, string Label, string Unit, IReadOnlyDictionary<DateOnly, double> Points);
public sealed record PatternPair(DateOnly Day, DateOnly OtherDay, double First, double Second);
public sealed record PatternFinding(string Key, string First, string Second, string FirstUnit, string SecondUnit,
    int LagDays, int Samples, double Rho, double PValue, double AdjustedP, IReadOnlyList<PatternPair> Evidence,
    bool StrongTimeTrends = false, double? TimeAdjustedRho = null);

public static class PatternAnalysis
{
    public const int MinimumSamples = 12;
    public const int Permutations = 1999;
    public const int MaximumFindings = 8;

    public static double? Spearman(IReadOnlyList<double> x, IReadOnlyList<double> y)
    {
        if (x.Count != y.Count || x.Count < 2 || x.Any(v => !double.IsFinite(v)) || y.Any(v => !double.IsFinite(v)))
            return null;
        return Pearson(Ranks(x), Ranks(y));
    }

    public static double[] Ranks(IReadOnlyList<double> values)
    {
        var order = Enumerable.Range(0, values.Count).OrderBy(i => values[i]).ToArray();
        var result = new double[values.Count];
        for (var start = 0; start < order.Length;)
        {
            var end = start + 1;
            while (end < order.Length && values[order[end]] == values[order[start]])
                end++;
            var average = (start + 1 + end) / 2d;
            for (var i = start; i < end; i++)
                result[order[i]] = average;
            start = end;
        }
        return result;
    }

    private static double? Pearson(double[] x, double[] y)
    {
        var a = x.Average();
        var b = y.Average();
        double cross = 0, xx = 0, yy = 0;
        for (var i = 0; i < x.Length; i++)
        {
            var dx = x[i] - a;
            var dy = y[i] - b;
            cross += dx * dy;
            xx += dx * dx;
            yy += dy * dy;
        }
        return xx == 0 || yy == 0 ? null : Math.Clamp(cross / Math.Sqrt(xx * yy), -1, 1);
    }

    public static IReadOnlyList<PatternFinding> Find(IReadOnlyDictionary<string, MetricSeries> series)
    {
        var tested = new List<PatternFinding>();
        foreach (var (a, b, lag) in PatternComparisons.Candidates(series))
        {
            var first = series[a];
            var second = series[b];
            if (first.Points.Count < MinimumSamples || second.Points.Count < MinimumSamples)
                continue;
            var pairs = PatternComparisons.Pairs(series, new(a, b, lag));
            if (pairs.Length < MinimumSamples || pairs[^1].Day.DayNumber - pairs[0].Day.DayNumber < 21)
                continue;
            var x = pairs.Select(p => p.First).ToArray();
            var y = pairs.Select(p => p.Second).ToArray();
            if (x.Distinct().Count() < 4 || y.Distinct().Count() < 4)
                continue;
            var rho = Spearman(x, y);
            if (rho is null)
                continue;
            var ranksX = Ranks(x);
            var ranksY = Ranks(y);
            var time = pairs.Select(p => (double)p.Day.DayNumber).ToArray();
            var timeX = Pearson(ranksX, time) ?? 0;
            var timeY = Pearson(ranksY, time) ?? 0;
            var strongTrends = Math.Abs(timeX) > .8 && Math.Abs(timeY) > .8;
            var denominator = Math.Sqrt((1 - timeX * timeX) * (1 - timeY * timeY));
            double? partial = denominator < 1e-8 ? null : Math.Clamp((rho.Value - timeX * timeY) / denominator, -1, 1);
            var preliminary = new PatternFinding($"{a}|{b}|{lag}", first.Label, second.Label, first.Unit, second.Unit, lag, pairs.Length,
                Math.Round(rho.Value, 4), 1, 1, pairs, strongTrends, partial);
            if (Math.Abs(rho.Value) < .65 || !Stable(preliminary)
                || strongTrends && !(partial is { } adjustedRho && Math.Abs(adjustedRho) >= .4 && Math.Sign(adjustedRho) == Math.Sign(rho.Value)))
            {
                // Keep every eligible test in the correction family, without permuting tests that cannot pass.
                tested.Add(preliminary);
                continue;
            }
            // Monte Carlo permutation test, reproducible and with the observed permutation included.
            var random = new Random(74191);
            var shuffled = ranksY.ToArray();
            var extremes = 1;
            var blocks = Enumerable.Range(0, (ranksY.Length + 1) / 2).ToArray();
            for (var permutation = 0; permutation < Permutations; permutation++)
            {
                // Preserve short runs rather than treating every adjacent personal record as independent.
                for (var i = blocks.Length - 1; i > 0; i--)
                {
                    var j = random.Next(i + 1);
                    (blocks[i], blocks[j]) = (blocks[j], blocks[i]);
                }
                var position = 0;
                foreach (var block in blocks)
                {
                    for (var i = block * 2; i < Math.Min(block * 2 + 2, ranksY.Length); i++)
                    {
                        shuffled[position++] = ranksY[i];
                    }
                }
                if (Math.Abs(Pearson(ranksX, shuffled) ?? 0) >= Math.Abs(rho.Value) - 1e-12)
                    extremes++;
            }
            tested.Add(preliminary with
            {
                PValue = extremes / (double)(Permutations + 1)
            });
        }
        // Benjamini–Hochberg across every eligible test, including weak/non-significant results.
        var ordered = tested.OrderBy(p => p.PValue).ToArray();
        double adjusted = 1;
        for (var i = ordered.Length - 1; i >= 0; i--)
        {
            adjusted = Math.Min(adjusted, ordered[i].PValue * ordered.Length / (i + 1));
            ordered[i] = ordered[i] with
            {
                AdjustedP = Math.Min(1, adjusted)
            };
        }
        return ordered.Where(p => p.AdjustedP <= .05 && Math.Abs(p.Rho) >= .65 && Stable(p)
                && (!p.StrongTimeTrends || p.TimeAdjustedRho is { } partial && Math.Abs(partial) >= .4 && Math.Sign(partial) == Math.Sign(p.Rho)))
            .OrderByDescending(p => Math.Abs(p.Rho))
            .DistinctBy(p => PatternComparisons.PairIdentity(p.Key.Split('|')[0], p.Key.Split('|')[1]))
            .Take(MaximumFindings).ToArray();
    }

    private static bool Stable(PatternFinding finding)
    {
        var half = finding.Evidence.Count / 2;
        return new[] { finding.Evidence.Take(half), finding.Evidence.Skip(half) }.All(part =>
        {
            var points = part.ToArray();
            var rho = Spearman(points.Select(p => p.First).ToArray(), points.Select(p => p.Second).ToArray());
            return rho is not null && Math.Sign(rho.Value) == Math.Sign(finding.Rho) && Math.Abs(rho.Value) >= .4;
        });
    }
}
