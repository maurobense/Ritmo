using System.Text.Json.Serialization;
namespace Ritmo;

public record Nutrients(
    decimal Calories,
    decimal Protein,
    decimal Carbs,
    decimal Fat)
{
    public static Nutrients Zero { get; } = new(0, 0, 0, 0);
    public static Nutrients operator +(Nutrients left, Nutrients right) => new(
        left.Calories + right.Calories, left.Protein + right.Protein,
        left.Carbs + right.Carbs, left.Fat + right.Fat);

    public Nutrients Scale(decimal factor) => new(
        Calories * factor, Protein * factor, Carbs * factor, Fat * factor);

    public Nutrients Rounded(int digits = 2)
    {
        return new(Math.Round(Calories, digits), Math.Round(Protein, digits),
            Math.Round(Carbs, digits), Math.Round(Fat, digits));
    }
}

