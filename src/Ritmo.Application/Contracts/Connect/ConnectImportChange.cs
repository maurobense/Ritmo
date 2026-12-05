using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectImportChange(
    string Action,
    string Item,
    string? Before = null,
    string? After = null);

