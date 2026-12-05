using System.Text.Json.Serialization;
namespace Ritmo;

public class SheetLoad : IUserRecord

{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public DateOnly Day
    {
        get; set;
    }
    public Guid RoutineId
    {
        get; set;
    }
    public Guid RoutineExerciseId
    {
        get; set;
    }
    public required string RoutineName
    {
        get; set;
    }
    public required string ExerciseName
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
    public string? Effort
    {
        get; set;
    }
}

