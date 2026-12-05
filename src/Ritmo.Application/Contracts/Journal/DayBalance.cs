namespace Ritmo.Application.Contracts;

public record DayBalance(
    Nutrients Consumed,
    int Burned,
    int? Credited,
    int? StepCalories,
    int StepCredited,
    int? Budget,
    decimal? Remaining,
    int MealsLogged,
    ActivityBreakdown Activity);

