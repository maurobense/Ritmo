using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Ritmo.Application.Connect;

public sealed partial class ConnectImportUseCases(
    IRitmoSession session,
    ConnectSettings configuration,
    NutritionUseCases nutrition,
    TrainingUseCases training,
    WellnessUseCases wellnessCases,
    GoalUseCases goals,
    ReportingQueries reporting)
{
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        PropertyNameCaseInsensitive = false,
        NumberHandling = JsonNumberHandling.Strict,
        AllowDuplicateProperties = false,
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow,
        MaxDepth = 32
    };
    private sealed record Candidate(
        int Index,
        ConnectRecord Input,
        string Fingerprint,
        string? Before);
    private sealed record Staged(
        ConnectRow Row,
        string? Fingerprint = null,
        string? Before = null,
        Guid? RecordId = null);
    private sealed record UndoItem(string Kind, Guid RecordId, string Fingerprint);
    public const int MaxRecords = 30;
    public const int MaxBytes = 100 * 1024;
    public static T Parse<T>(JsonElement value)
    where T : class
    {
        return value.Deserialize<T>(Json) ?? throw new JsonException("Se esperaba un objeto JSON.");
    }
    public string TimeZone => configuration.TimeZone;
    public DateOnly Today => DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeBySystemTimeZoneId(DateTimeOffset.UtcNow, TimeZone).DateTime);

    public async Task<ConnectPreview> Preview(
        ConnectFile input,
        string? authorizationId,
        Uri? origin,
        CancellationToken ct)
    {
        if (input.Version != 1 || input.Records is not { Count: > 0 and <= MaxRecords })
            throw new ApplicationProblem($"Usá el formato versión 1 con entre 1 y {MaxRecords} registros.");
        if (JsonSerializer.SerializeToUtf8Bytes(input, Json).Length > MaxBytes)
            throw new ApplicationProblem("El archivo supera los 100 KB.", FailureKind.PayloadTooLarge);
        var now = DateTimeOffset.UtcNow;
        // Expired reviews are not audit records and should not retain their private contents.
        await session.Connect.DeleteExpiredPreviewsAsync(ct, now);
        var rows = Enumerable.Repeat<ConnectRow>(null!, input.Records.Count).ToList();
        var candidates = new List<Candidate>();
        var seen = new HashSet<string>();
        var days = new HashSet<(string, DateOnly)>();
        // Preview dependent records against the same prospective catalog, then undo all domain writes.
        // Only the review itself is persisted after this transaction has rolled back.
        await using (var previewTransaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            try
            {
                await session.AcquireAccountLockAsync(ct);
                foreach (var item in input.Records.Select((record, index) => (record, index))
                    .OrderBy(item => ImportPriority(item.record?.Kind ?? ""))
                    .ThenBy(item => item.record?.Kind == "weight" ? item.record.Day : DateOnly.MinValue))
                {
                    var (record, index) = item;
                    var staged = await Stage(index, record, cancellationToken: ct);
                    var row = staged.Row;
                    if (staged.Fingerprint is string hash && row.Status == "ready")
                    {
                        if (!seen.Add(hash))
                            row = row with
                            {
                                Status = "duplicate",
                                Detail = "Este registro está repetido en el archivo."
                            };
                        else if (Daily(row.Kind) && !days.Add((row.Kind, row.Day)))
                            row = row with
                            {
                                Status = "invalid",
                                Detail = "Elegí un solo registro de este tipo para esa fecha."
                            };
                        else
                        {
                            candidates.Add(new Candidate(index, record!, hash, staged.Before));
                            await session.SaveChangesAsync(ct);
                        }
                    }

                    rows[index] = row;
                    session.ClearTracking();
                }
            }
            finally
            {
                await previewTransaction.RollbackAsync(CancellationToken.None);
                session.ClearTracking();
            }
        }

        if (candidates.Count == 0)
            return new(null, null, null, rows);
        var batch = new ConnectBatch
        {
            UserId = session.CurrentUserId,
            AuthorizationId = authorizationId,
            CreatedAt = now,
            ExpiresAt = now.AddMinutes(30),
            Payload = JsonSerializer.Serialize(candidates, Json),
            Rows = JsonSerializer.Serialize(rows, Json)
        };
        session.Add(batch);
        await session.SaveChangesAsync(ct);
        return MakePreview(batch, rows, origin);
    }

    public async Task<ConnectPreview> Review(Guid id, CancellationToken ct)
    {
        var batch = await Find(id, ct);
        return MakePreview(batch, ReadRows(batch), null);
    }

    public async Task<ConnectResult> Confirm(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var batch = await Find(id, ct);
        if (batch.AuthorizationId is not null)
        {
            batch.ApprovedAt ??= DateTimeOffset.UtcNow;
            await session.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new(id, batch.SavedAt == null ? "approved" : "saved", ReadRows(batch));
        }

        var result = await Commit(batch, ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    public async Task<ConnectResult> Save(
        Guid id,
        string authorizationId,
        string[] kinds,
        IConnectGrants grants,
        CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        if (!await grants.IsActive(session.CurrentUserId, authorizationId, ct))
            throw new ApplicationProblem("Esta conexión ya no está autorizada.", FailureKind.Forbidden);
        var batch = await Find(id, ct);
        if (batch.AuthorizationId != authorizationId)
            throw new ApplicationProblem("La revisión pertenece a otra conexión.", FailureKind.NotFound);
        if (batch.ApprovedAt == null)
            throw new ApplicationProblem("Abrí el enlace de la vista previa y confirmá en Ritmo antes de guardar.", FailureKind.Conflict);
        if (kinds.Length != 0
            && ReadRows(batch).Any(row => (row.Status is "ready" or "saved") && !kinds.Contains(row.Kind)))
            throw new ApplicationProblem("Esta herramienta guarda un solo grupo de registros. Usá save_multiple_records para el lote completo.");
        var result = await Commit(batch, ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    public async Task<object[]> History(CancellationToken ct)
    {
        return (await session.Connect.ListImportHistoryAsync(ct))
            .Select(b => (object)new
            {
                b.Id,
                b.SavedAt,
                b.UndoneAt,
                canUndo = b.UndoneAt == null && b.UndoPayload != null,
                source = b.AuthorizationId == null ? "json" : "mcp",
                rows = ReadRows(b)
            }).ToArray();
    }
    private async Task<ConnectBatch> Find(Guid id, CancellationToken ct)
    {
        var batch = await session.Connect.FindPreviewAsync(id, ct);
        if (batch is null || batch.SavedAt == null && batch.ExpiresAt <= DateTimeOffset.UtcNow)
            throw new ApplicationProblem("La vista previa venció o no está disponible. Volvé a validar el lote.", FailureKind.NotFound);
        return batch;
    }

    // Serialize writes and confirmations for one account, but keep unrelated accounts independent.
    private async Task<ConnectResult> Commit(ConnectBatch batch, CancellationToken ct)
    {
        var rows = ReadRows(batch);
        if (batch.SavedAt != null)
            return new(batch.Id, "saved", rows);
        var candidates = JsonSerializer.Deserialize<Candidate[]>(batch.Payload!, Json)!;
        var undo = new List<UndoItem>();
        foreach (var item in candidates)
        {
            var staged = await Stage(item.Index, item.Input, ct);
            if (staged.Row.Status == "duplicate")
            {
                rows[item.Index] = staged.Row;
                // A duplicate can be detected after the shared handler has staged a change.
                // Nothing new has been saved for this row. Detach its changes before continuing.
                session.ClearTracking();
                session.Attach(batch);
                continue;
            }

            if (staged.Row.Status != "ready" || staged.Before != item.Before || staged.Fingerprint != item.Fingerprint)
                throw new ApplicationProblem($"Cambió el registro {item.Index + 1} desde la revisión. Volvé a validar. No se guardó este lote.", FailureKind.Conflict);
            if (Receipted(staged.Row.Kind))
                session.Add(new ConnectReceipt { UserId = session.CurrentUserId, BatchId = batch.Id, Fingerprint = item.Fingerprint });
            await session.SaveChangesAsync(ct);
            if (item.Before is null && staged.RecordId is Guid recordId && staged.Row.Kind is "meal" or "training" or "cardio" or "recipe")
                undo.Add(new(staged.Row.Kind, recordId, item.Fingerprint));
            rows[item.Index] = staged.Row with
            {
                Status = "saved",
                RecordId = staged.RecordId
            };
        }

        batch.ApprovedAt ??= DateTimeOffset.UtcNow;
        batch.SavedAt = DateTimeOffset.UtcNow;
        batch.Payload = null;
        batch.UndoPayload = undo.Count == 0 ? null : JsonSerializer.Serialize(undo, Json);
        batch.Rows = JsonSerializer.Serialize(rows, Json);
        await session.SaveChangesAsync(ct);
        return new(batch.Id, "saved", rows);
    }

    public async Task<object> Undo(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var batch = await Find(id, ct);
        if (batch.SavedAt is null || batch.UndoneAt is not null || string.IsNullOrWhiteSpace(batch.UndoPayload))
            throw new ApplicationProblem("Esta importación no tiene registros nuevos que se puedan deshacer.", FailureKind.Conflict);
        var items = JsonSerializer.Deserialize<List<UndoItem>>(batch.UndoPayload, Json) ?? [];
        var removed = 0;
        foreach (var item in items.AsEnumerable().Reverse())
        {
            removed += item.Kind switch
            {
                "meal" => await session.DeleteRecordAsync<MealEntry>(item.RecordId, ct),
                "training" => await session.DeleteRecordAsync<Workout>(item.RecordId, ct),
                "cardio" => await session.DeleteRecordAsync<Workout>(item.RecordId, ct, cardioOnly: true),
                "recipe" => await session.DeleteRecordAsync<Recipe>(item.RecordId, ct),
                _ => 0
            };
            await session.Connect.DeleteReceiptAsync(item.Fingerprint, ct);
        }
        batch.UndoneAt = DateTimeOffset.UtcNow;
        batch.UndoPayload = null;
        var rows = ReadRows(batch).Select(row => items.Any(item => item.RecordId == row.RecordId)
            ? row with
            {
                Status = "undone",
                Detail = "Se quitó lo agregado por esta importación."
            } : row).ToList();
        batch.Rows = JsonSerializer.Serialize(rows, Json);
        await session.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return new
        {
            batch.Id,
            removed,
            rows
        };
    }
}

