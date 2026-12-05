using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace Ritmo.Application.Nutrition;

public static class SharedFoods
{
    public static string Key(Food food) => Key(food.Name, food.Unit, food.ReferenceAmount, food.Nutrition);
    public static string Key(
        string name,
        string unit,
        decimal reference,
        Nutrients nutrition)
    {
        return string.Join('|', name.Trim().ToUpperInvariant(), unit, reference.ToString("G29", CultureInfo.InvariantCulture),
            nutrition.Calories.ToString("G29", CultureInfo.InvariantCulture), nutrition.Protein.ToString("G29", CultureInfo.InvariantCulture),
            nutrition.Carbs.ToString("G29", CultureInfo.InvariantCulture), nutrition.Fat.ToString("G29", CultureInfo.InvariantCulture));
    }
    public static string VisibilityKey(Food food) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(Key(food))));
    public static async Task<List<Food>> List(IRitmoSession session, CancellationToken ct)
    {
        var hidden = (await session.FoodCatalog.ListHiddenFoodKeysAsync(ct)).ToHashSet();
        return (await session.FoodCatalog.ListVisibleFoodDefinitionsAsync(ct))

            .Where(f => !hidden.Contains(VisibilityKey(f))).GroupBy(Key)

            .Select(group => group.OrderByDescending(f => f.UserId == session.CurrentUserId)
                .ThenBy(f => f.Id).First())

            .OrderBy(f => f.Name)
            .ThenBy(f => f.Id).ToList();
    }
}

