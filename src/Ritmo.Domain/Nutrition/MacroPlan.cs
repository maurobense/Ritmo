namespace Ritmo;

public record MacroTargets(int Calories, decimal Protein, decimal Carbs, decimal Fat);

public static class MacroPlan
{
    public const decimal RoundingTolerance = 0.05m;
    public static decimal Calories(decimal protein, decimal carbs, decimal fat) => 4 * protein + 4 * carbs + 9 * fat;
    public static bool Matches(int calories, decimal protein, decimal carbs, decimal fat) =>
        calories > 0 && protein >= 0 && carbs >= 0 && fat >= 0 && Math.Abs(Calories(protein, carbs, fat) - calories) <= RoundingTolerance;

    public static MacroTargets? Fit(int calories, decimal protein, decimal carbs, decimal fat)
    {
        var energy = Calories(protein, carbs, fat);
        if (calories <= 0 || energy <= 0 || protein < 0 || carbs < 0 || fat < 0)
            return null;
        if (protein + carbs == 0)
            return new(calories, 0, 0, Math.Round(calories / 9m, 2, MidpointRounding.AwayFromZero));

        // Hundredths of a gram: fat in multiples of four makes the remaining 4 kcal/g units exact.
        var fatUnits = (int)Math.Round(fat * calories * 100 / energy / 4, 0, MidpointRounding.AwayFromZero) * 4;
        fatUnits = Math.Clamp(fatUnits, 0, calories * 100 / 36 * 4);
        var remainingUnits = (calories * 100 - 9 * fatUnits) / 4;
        var proteinUnits = (int)Math.Round(remainingUnits * protein / (protein + carbs), 0, MidpointRounding.AwayFromZero);
        return new(calories, proteinUnits / 100m, (remainingUnits - proteinUnits) / 100m, fatUnits / 100m);
    }

    public static MacroTargets? ForGoal(Goal? goal, int? budget) => goal is null || budget is null
        ? null : Fit(budget.Value, goal.Protein, goal.Carbs, goal.Fat);
}
