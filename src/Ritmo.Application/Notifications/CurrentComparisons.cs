namespace Ritmo.Application.Notifications;

public sealed record CurrentComparison(string Id, DateOnly From, DateOnly Through, DataObservation Observation);
public sealed record CurrentComparisonSnapshot(DateOnly Through, DateTimeOffset UpdatedAt, IReadOnlyList<CurrentComparison> Comparisons);

public static class CurrentComparisons
{
    public static CurrentComparisonSnapshot Build(NotificationSnapshot snapshot, DateOnly through, DateTimeOffset now)
    {
        var series = AutomaticReportBuilder.Series(snapshot, through);
        var comparisons = PatternComparisons.Observations(series).Select(observation => new CurrentComparison(
            NotificationUseCases.Hash(observation.Key),
            observation.Evidence.Min(p => p.Day),
            observation.Evidence.Max(p => p.OtherDay),
            observation)).ToArray();
        // Read-time projections: never persist a report or emit a notification when a view is opened.
        return new(through, now, comparisons);
    }
}
