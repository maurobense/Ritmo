using System.Text.Json.Serialization;
namespace Ritmo;

public class Workout : IUserRecord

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
    public Guid? RoutineId
    {
        get; set;
    }
    [JsonIgnore]
    public DateTimeOffset? RecordedAt
    {
        get; set;
    }
    public required string Name
    {
        get; set;
    }
    [JsonIgnore]
    public int RecordedMinutes
    {
        get; set;
    }
    [JsonIgnore]
    public decimal? PreciseMinutes
    {
        get; set;
    }
    [System.ComponentModel.DataAnnotations.Schema.NotMapped]
    public decimal Minutes
    {
        get => PreciseMinutes ?? RecordedMinutes;
        set
        {
            PreciseMinutes = value;
            RecordedMinutes = (int)Math.Round(value, MidpointRounding.AwayFromZero);
        }
    }
    public decimal WeightKg
    {
        get; set;
    }
    public string? Effort
    {
        get; set;
    }
    public string? CardioActivity
    {
        get; set;
    }
    public decimal? DistanceKm
    {
        get; set;
    }
    public string? Notes
    {
        get; set;
    }
    public int Calories
    {
        get; set;
    }
    public int? ReportedCalories
    {
        get; set;
    }
    public decimal? AverageMet
    {
        get; set;
    }
    public decimal? MaxSpeedKph
    {
        get; set;
    }
    public int? AveragePaceSecondsPerKm
    {
        get; set;
    }
    public List<Exercise> Exercises { get; set; } = [];
}

