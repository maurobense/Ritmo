using System.Text.Json.Serialization;
namespace Ritmo;

public class WellnessEntry : IUserRecord
{
    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public DateOnly Day
    {
        get; set;
    }
    public decimal? SleepHours
    {
        get; set;
    }
    public int? SleepQuality
    {
        get; set;
    }
    public int? Energy
    {
        get; set;
    }
    public int? Mood
    {
        get; set;
    }
    public int? Stress
    {
        get; set;
    }
    public int? Fatigue
    {
        get; set;
    }
    public int? Soreness
    {
        get; set;
    }
    public int? Recovery
    {
        get; set;
    }
    public int? Motivation
    {
        get; set;
    }
    public int? BorgRpe
    {
        get; set;
    }
    public decimal? BorgCr10
    {
        get; set;
    }
    public string? Notes
    {
        get; set;
    }
}

