namespace Ritmo.Application.Contracts;

public record GoalInput(
    string Mode,
    int MaintenanceCalories,
    int Adjustment,
    int ExerciseCredit,
    decimal WeightKg,
    decimal Protein,
    decimal Carbs,
    decimal Fat,
    int StepCredit = 50,
    decimal? WeeklyWeightChangeKg = null);

