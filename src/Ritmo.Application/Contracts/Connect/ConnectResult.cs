using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectResult(
    Guid PreviewId,
    string Status,
    IReadOnlyList<ConnectRow> Rows);

