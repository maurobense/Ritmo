using System.Text.Json.Serialization;
namespace Ritmo;

public class Exercise
{
    public Guid Id { get; set; } = Guid.NewGuid();
    [JsonIgnore]
    public int Position
    {
        get; set;
    }
    public Guid? RoutineExerciseId
    {
        get; set;
    }
    public required string Name
    {
        get; set;
    }
    public int Sets
    {
        get; set;
    }
    public int Reps
    {
        get; set;
    }
    public int? RepsMax
    {
        get; set;
    }
    public string Measurement { get; set; } = "reps";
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
    public string? LoadNote
    {
        get; set;
    }
    public string? SupersetGroup
    {
        get; set;
    }
    public string? Effort
    {
        get; set;
    }
    public List<WorkoutSet> CompletedSets { get; set; } = [];
}

