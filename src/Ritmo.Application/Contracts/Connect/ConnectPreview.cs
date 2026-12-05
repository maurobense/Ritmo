using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectPreview(
    Guid? PreviewId,
    DateTimeOffset? ExpiresAt,
    string? ApprovalUrl,
    IReadOnlyList<ConnectRow> Rows,
    string Source = "json",
    string Status = "pending");

