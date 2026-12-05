using Ritmo;
using Ritmo.Application.Contracts;
using Ritmo.Application.Training;
using Xunit;

namespace Ritmo.Backend.Tests;

public sealed class SupersetTests
{
    private static ExerciseInput Exercise(string name, int sets, string? group = null) =>
        new(name, sets, 10, null, SupersetGroup: group);

    [Fact]
    public void Superset_requires_exactly_two_exercises_with_equal_rounds()
    {
        Assert.True(ExerciseRules.AreSupersets([Exercise("Press", 4, "A"), Exercise("Vuelos", 4, "A")]));
        Assert.False(ExerciseRules.AreSupersets([Exercise("Press", 4, "A")]));
        Assert.False(ExerciseRules.AreSupersets([Exercise("Press", 4, "A"), Exercise("Vuelos", 3, "A")]));
        Assert.False(ExerciseRules.AreSupersets([Exercise("Press", 4, "A"), Exercise("Vuelos", 4, "A"), Exercise("Fondos", 4, "A")]));
    }

    [Fact]
    public void Ordinary_exercises_remain_compatible()
    {
        Assert.True(ExerciseRules.AreSupersets([Exercise("Sentadilla", 4), Exercise("Prensa", 4)]));
    }
}
