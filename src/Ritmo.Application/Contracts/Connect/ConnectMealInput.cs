using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectMealInput(
    string MealType,
    decimal Quantity,
    string Source,
    Guid? SourceId = null,
    string? Name = null,
    decimal ReferenceAmount = 0,
    string? Unit = null,
    Nutrients? Nutrition = null,
    Dictionary<Guid, decimal>? IngredientAmounts = null,
    string? SourceName = null,
    DateOnly Day = default,
    bool SaveAsRecipe = false);

