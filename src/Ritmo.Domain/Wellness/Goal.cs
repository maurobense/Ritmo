using System.Text.Json.Serialization;
namespace Ritmo;

public class Goal : IUserRecord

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
    public required string Mode
    {
        get; set;
    }
    public int MaintenanceCalories
    {
        get; set;
    }
    public int Adjustment
    {
        get; set;
    }
    public int ExerciseCredit
    {
        get; set;
    }
    public int StepCredit { get; set; } = 50;
    public decimal WeightKg
    {
        get; set;
    }
    public decimal Protein
    {
        get; set;
    }
    public decimal Carbs
    {
        get; set;
    }
    public decimal Fat
    {
        get; set;
    }
    public decimal? WeeklyWeightChangeKg
    {
        get; set;
    }
    public int BaseCalories => Mode switch
    {
        "lose" => MaintenanceCalories - Adjustment,
        "gain" => MaintenanceCalories + Adjustment,
        _ => MaintenanceCalories
    };
}

