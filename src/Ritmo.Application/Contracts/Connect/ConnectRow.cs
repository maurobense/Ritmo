using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectRow(
    int Index,
    string Kind,
    DateOnly Day,
    string Status,
    string? Detail,
    JsonElement? Record,
    bool Estimated,
    string? EstimateNote,
    Guid? RecordId = null);

