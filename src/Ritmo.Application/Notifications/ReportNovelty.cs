using System.Text.Json;

namespace Ritmo.Application.Notifications;

public static class ReportNovelty
{
    public static bool ShouldPublish(PatternFinding finding, IEnumerable<AutomaticReport> reports)
    {
        var keys = finding.Key.Split('|');
        var prefix = $"pattern:v2:{NotificationUseCases.Hash(PatternComparisons.PairIdentity(keys[0], keys[1]))}:";
        var previous = reports.Where(r => r.Kind == "pattern" && r.ReportKey.StartsWith(prefix, StringComparison.Ordinal))
            .OrderByDescending(r => r.CreatedAt).FirstOrDefault();
        if (previous is null)
            return true;
        PatternFinding? earlier;
        try
        {
            using var evidence = JsonDocument.Parse(previous.Evidence);
            earlier = evidence.RootElement.GetProperty("finding").Deserialize<PatternFinding>(NotificationUseCases.Json);
        }
        catch (Exception error) when (error is JsonException or KeyNotFoundException)
        {
            // An unreadable historical report must not cause repeated alerts.
            return false;
        }
        if (earlier is null || earlier.Evidence.Count == 0)
            return false;
        var oldDates = earlier.Evidence.Select(p => p.Day).ToHashSet();
        var newDates = finding.Evidence.Where(p => !oldDates.Contains(p.Day))
            .Select(p => p.Day).Distinct().Count();
        if (newDates < 3)
            return false;
        // Notification thresholds, not statistical significance thresholds. Find() has already applied its controls.
        return finding.LagDays != earlier.LagDays || Math.Sign(finding.Rho) != Math.Sign(earlier.Rho)
            || Math.Abs(finding.Rho - earlier.Rho) >= .2;
    }
}
