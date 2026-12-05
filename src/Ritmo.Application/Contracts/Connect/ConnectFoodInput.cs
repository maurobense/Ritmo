using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectFoodInput(
    string Name,
    string Unit,
    decimal ReferenceAmount,
    Nutrients Nutrition,
    Guid? Id = null);

