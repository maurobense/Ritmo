using System.Collections.Frozen;
namespace Ritmo.Application.Common;

public static class InputRules
{
    public static readonly IReadOnlySet<string> Units = new[] {
        "g",
        "ml",
        "unidad",
        "porción"
    }.ToFrozenSet(StringComparer.Ordinal);
    public static readonly IReadOnlySet<string> MealTypes = new[] {
        "breakfast",
        "lunch",
        "snack",
        "dinner"
    }.ToFrozenSet(StringComparer.Ordinal);
    public static readonly IReadOnlySet<string> GoalModes = new[] {
        "lose",
        "maintain",
        "gain"
    }.ToFrozenSet(StringComparer.Ordinal);
    public static bool IsName([System.Diagnostics.CodeAnalysis.NotNullWhen(true)] string? name) => name?.Trim().Length is > 0 and <= 120;
    public static bool IsQuantity(decimal quantity) => quantity is >= 0.01m and <= 10000 && Math.Round(quantity, 4) == quantity;
    public static bool IsWeight(decimal weight) => weight is >= 1 and <= 650;
    public static bool IsMacro(decimal value) => value is >= 0 and <= 10000;
    public static bool IsNutrition([System.Diagnostics.CodeAnalysis.NotNullWhen(true)] Nutrients? nutrients)
    {
        return nutrients is not null && nutrients.Calories is >= 0 and <= 100000 && IsMacro(nutrients.Protein)
            && IsMacro(nutrients.Carbs)
            && IsMacro(nutrients.Fat);
    }
    public static bool IsLoad(decimal? kg, decimal? plates)
    {
        return (kg is null or (>= 0 and <= 2000)) && (plates is null or (>= 0 and <= 2000)) && (kg is null || plates is null);
    }
}

