namespace Ritmo;

/// <summary>Rebases an existing personal plan without inventing a new calorie or macro prescription.</summary>
public static class NutritionPlanAdjustment
{
    // Weight contributes 10 kcal/kg to Mifflin–St Jeor resting expenditure. The 1.2 baseline
    // assumes activity is credited separately, as it is in Ritmo; age/height/sex are not re-estimated.
    private const decimal MaintenanceChangePerKg = 12m;

    public static Goal? ForWeight(Goal reference, DateOnly day, decimal weightKg)
    {
        if (reference.WeightKg <= 0 || weightKg <= 0 || reference.BaseCalories <= 0
            || reference.WeightKg == weightKg)
            return null;

        // Calibrate from the personal maintenance instead of scaling its weight-independent components.
        var maintenance = Math.Round(reference.MaintenanceCalories + MaintenanceChangePerKg * (weightKg - reference.WeightKg),
            MidpointRounding.AwayFromZero);
        if (maintenance is < 1 or > 15000)
            return null;

        var adjusted = new Goal
        {
            UserId = reference.UserId,
            Day = day,
            Mode = reference.Mode,
            MaintenanceCalories = (int)maintenance,
            Adjustment = reference.Adjustment,
            ExerciseCredit = reference.ExerciseCredit,
            StepCredit = reference.StepCredit,
            WeeklyWeightChangeKg = reference.WeeklyWeightChangeKg,
            WeightKg = weightKg
        };
        // A lower custom target may be saved explicitly, but weight tracking must not keep cutting it.
        if (adjusted.BaseCalories < Math.Min(reference.BaseCalories, 1500))
            return null;

        var macros = MacroPlan.ForGoal(reference, adjusted.BaseCalories);
        adjusted.Protein = macros?.Protein ?? 0;
        adjusted.Carbs = macros?.Carbs ?? 0;
        adjusted.Fat = macros?.Fat ?? 0;
        if (adjusted.Protein > 10000 || adjusted.Carbs > 10000 || adjusted.Fat > 10000)
            return null;

        return adjusted;
    }
}
