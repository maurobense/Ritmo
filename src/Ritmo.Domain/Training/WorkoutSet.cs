using System.Text.Json.Serialization;
namespace Ritmo;

public class WorkoutSet
{
    public int Number
    {
        get; set;
    }
    public int Reps
    {
        get; set;
    }
    public int? DurationSeconds
    {
        get; set;
    }
    public int? RestSeconds
    {
        get; set;
    }
    public decimal? DistanceMeters
    {
        get; set;
    }
    public decimal? LoadKg
    {
        get; set;
    }
    public decimal? LoadPlates
    {
        get; set;
    }
}

