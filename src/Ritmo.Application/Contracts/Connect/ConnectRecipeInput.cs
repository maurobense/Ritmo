using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectRecipeInput(
    string Name,
    List<ConnectIngredientInput> Ingredients,
    decimal? Servings = null,
    Guid? Id = null,
    bool? IsPublic = null);

