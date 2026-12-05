namespace Ritmo.Application.Contracts;

public readonly record struct ActivityTotals(
    int Strength,
    int Cardio,
    int CardioSteps,
    decimal Minutes)
{
    public int Calories => Strength + Cardio;
}

