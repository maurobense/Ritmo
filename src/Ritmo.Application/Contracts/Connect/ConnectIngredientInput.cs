using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectIngredientInput(
    decimal Quantity,
    Guid? FoodId = null,
    string? FoodName = null);

