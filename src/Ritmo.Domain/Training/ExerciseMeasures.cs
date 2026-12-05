using System.Globalization;
using System.Text.RegularExpressions;
namespace Ritmo;

public static class ExerciseMeasures
{
    public static string Kind(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "repeticiones" => "reps",
            "tiempo" => "time",
            "distancia" => "distance",
            "intervalos" => "intervals",
            var kind => kind
        };
    }
    public static bool Valid(
        string? measurement,
        int reps,
        int? max,
        int? seconds,
        int? rest,
        decimal? meters)
    {
        return Kind(measurement) switch
        {
            "reps" => reps is >= 1 and <= 1000 && (max is null || max >= reps && max <= 1000)
                && seconds is null
                && rest is null
                && meters is null,
            "time" => seconds is >= 1 and <= 86400 && meters is null && rest is null,
            "distance" => meters is >= 0.1m and <= 1000000 && decimal.Round(meters.Value, 4) == meters
                && seconds is null
                && rest is null,
            "intervals" => seconds is >= 1 and <= 86400 && rest is >= 0 and <= 3600 && meters is null,
            _ => false
        };
    }
    public sealed record Target(
        string Measurement,
        int? DurationSeconds = null,
        int? RestSeconds = null,
        decimal? DistanceMeters = null,
        int? Sets = null);

    // Only recognize complete, unambiguous instructions; never infer a target from an exercise name.
    public static Target? FromNote(
        string? note,
        int? reps,
        int? max)
    {
        if (reps is > 1 || max.HasValue || string.IsNullOrWhiteSpace(note))
            return null;
        var text = note.Trim().ToLowerInvariant();
        var intervals = Regex.Match(text, @"^(\d+)\s+pasadas?\s+de\s+(\d+)\s+(?:segundos?|s)\s+de\s+trabajo\s+y\s+(\d+)\s+(?:segundos?|s)\s+de\s+pausa\.?$");
        if (intervals.Success && int.TryParse(intervals.Groups[1].Value, out var sets)
            &&
        int.TryParse(intervals.Groups[2].Value, out var work)
            && int.TryParse(intervals.Groups[3].Value, out var rest))
            return new("intervals", work, rest, Sets: sets);
        var duration = Regex.Match(text, @"^(\d+)\s*(minutos?|min|segundos?|s)\.?$");
        if (duration.Success && int.TryParse(duration.Groups[1].Value, out var value) && value <= 86400)
            return new("time", duration.Groups[2].Value.StartsWith("min") ? value * 60 : value);
        var distance = Regex.Match(text, @"^(\d+(?:[,.]\d+)?)\s*(metros?|m|kil[oó]metros?|km)\.?$");
        if (distance.Success
            && decimal.TryParse(distance.Groups[1].Value.Replace(',', '.'), NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture, out var meters))
            return new("distance", DistanceMeters: distance.Groups[2].Value.StartsWith('k') ? meters * 1000 : meters);
        return null;
    }

    public static string Summary(Exercise e)
    {
        return Kind(e.Measurement) switch
        {
            "time" => e.Sets + " × " + Seconds(e.DurationSeconds),
            "distance" => e.Sets + " × " + e.DistanceMeters?.ToString(CultureInfo.InvariantCulture) + " m",
            "intervals" => e.Sets + " pasadas · " + Seconds(e.DurationSeconds) + " de trabajo / " + Seconds(e.RestSeconds) + " de pausa",
            _ => e.Sets + " × " + e.Reps + (e.RepsMax.HasValue && e.RepsMax != e.Reps ? "–" + e.RepsMax : "")
        };
    }
    private static string Seconds(int? value) => value is > 0 && value % 60 == 0 ? value / 60 + " min" : value + " s";

}

