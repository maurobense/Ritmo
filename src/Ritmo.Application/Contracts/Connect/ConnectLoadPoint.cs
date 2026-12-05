using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectLoadPoint(
    DateOnly Day,
    decimal? LoadKg = null,
    decimal? LoadPlates = null,
    string? LoadNote = null,
    string? Effort = null);

