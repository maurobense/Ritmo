namespace Ritmo.Application.Goals;

public sealed class GoalUseCases(IRitmoSession session)
{
    internal async Task StageWeightAdjustment(DateOnly day, decimal weightKg, CancellationToken ct)
    {
        var reference = await session.Goals.GetEffectiveGoalForUpdateAsync(day, ct);
        if (reference is null)
            return;
        var adjusted = NutritionPlanAdjustment.ForWeight(reference, day, weightKg);
        if (adjusted is null)
            return;

        if (reference.Day != day)
        {
            // A new effective date preserves every earlier target and all recorded meals/workouts.
            session.Add(adjusted);
            return;
        }

        // Correcting today's measurement must update its target, not add a second target for that date.
        reference.MaintenanceCalories = adjusted.MaintenanceCalories;
        reference.WeightKg = adjusted.WeightKg;
        reference.Protein = adjusted.Protein;
        reference.Carbs = adjusted.Carbs;
        reference.Fat = adjusted.Fat;
    }

    public Task<UseCaseResult> SaveGoal(
        DateOnly day,
        GoalInput input,
        CancellationToken ct)
    {
        return Commit(StageGoal(day, input, ct), session, ct);
    }
    internal async Task<UseCaseResult> StageGoal(
        DateOnly day,
        GoalInput input,
        CancellationToken ct)
    {
        if (day == default || !GoalModes.Contains(input.Mode) || input.MaintenanceCalories is < 1 or > 15000

            || input.Adjustment is < 0 or > 15000
            || (input.Mode == "lose" && input.Adjustment >= input.MaintenanceCalories)

            || input.ExerciseCredit is < 0 or > 100
            || input.StepCredit is < 0 or > 100

            || !IsWeight(input.WeightKg)
            || input.WeeklyWeightChangeKg is <= 0 or > 10

            || !IsMacro(input.Protein)
            || !IsMacro(input.Carbs)
            || !IsMacro(input.Fat))
            return Invalid("Revisá el peso, las calorías y los macros. La meta base debe ser mayor que cero.");

        var baseCalories = input.MaintenanceCalories + (input.Mode == "lose" ? -input.Adjustment : input.Mode == "gain" ? input.Adjustment : 0);
        if (!MacroPlan.Matches(baseCalories, input.Protein, input.Carbs, input.Fat))
            return Invalid($"Tus macros deben sumar {baseCalories} kcal, la meta base después del ajuste diario. Usá «Adaptar a mi meta» para conservar tu reparto y hacerlos coincidir.");

        var goal = await session.Goals.FindGoalOnDateAsync(day, ct);
        if (goal is null)
        {
            goal = new Goal { UserId = session.CurrentUserId, Day = day, Mode = input.Mode };
            session.Add(goal);
        }
        goal.Mode = input.Mode;
        goal.MaintenanceCalories = input.MaintenanceCalories;
        goal.Adjustment = input.Mode == "maintain" ? 0 : input.Adjustment;
        goal.ExerciseCredit = input.ExerciseCredit;
        goal.StepCredit = input.StepCredit;
        goal.WeeklyWeightChangeKg = input.Mode == "maintain" ? null : input.WeeklyWeightChangeKg;
        goal.WeightKg = input.WeightKg;
        goal.Protein = input.Protein;
        goal.Carbs = input.Carbs;
        goal.Fat = input.Fat;
        return UseCaseResult.Ok(goal);
    }

}

