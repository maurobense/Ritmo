namespace Ritmo.Application.Contracts;

public record ActivityBreakdown(
    int StrengthCalories,
    int? StrengthCredit,
    int CardioCalories,
    int? CardioCredit,
    int? WalkingSteps);

