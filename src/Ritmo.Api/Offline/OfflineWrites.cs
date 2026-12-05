using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

using Microsoft.Extensions.Options;

namespace Ritmo.Api.Offline;

public static class OfflineWrites
{
    private static readonly JsonSerializerOptions TextJson = new() { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    public static async ValueTask<object?> Handle(EndpointFilterInvocationContext invocation, EndpointFilterDelegate next)
    {
        var context = invocation.HttpContext;
        if (!context.Request.Headers.TryGetValue("X-Ritmo-Operation", out var operation))
            return await next(invocation);
        var path = context.Request.Path.Value ?? "";
        if (!Guid.TryParse(operation, out var id) || id == Guid.Empty
            ||
        !Regex.IsMatch(path, @"^/api/(meals(?:/batch|/[0-9a-f-]+)?|(?:live-workouts|workouts|cardio)(?:/[0-9a-f-]+)?|(?:steps|water|water-goals|weights|wellness|goals)/\d{4}-\d{2}-\d{2}|profile)$")
            ||
        context.Request.Method is not ("POST" or "PUT" or "DELETE"))
            return Results.Problem("Este cambio necesita conexión para guardarse.", statusCode: 400);

        var db = context.RequestServices.GetRequiredService<IRitmoSession>();
        var ct = context.RequestAborted;
        context.Request.Body.Position = 0;
        using var body = new StreamReader(context.Request.Body, leaveOpen: true);
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(
                    context.Request.Method + path + await body.ReadToEndAsync(ct))));
        await using var transaction = await db.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.AcquireAccountLockAsync(ct);
        var existing = await db.Offline.FindReceiptAsync(id, ct);
        if (existing is not null)
        {
            if (existing.RequestHash != hash)
                return Results.Problem("Este pendiente cambió después de guardarse. Revisá tu diario.", statusCode: 409);
            return existing.Status == 204 ? Results.NoContent() : Results.Content(existing.Response, "application/json", statusCode: existing.Status);
        }

        var json = context.RequestServices.GetRequiredService<IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions>>().Value.SerializerOptions;
        if (context.Request.Headers.TryGetValue("X-Ritmo-Before", out var before))
        {
            var current = await Current(db, path, ct);
            if (!string.Equals(before, Fingerprint(JsonSerializer.SerializeToElement(current, json)), StringComparison.OrdinalIgnoreCase))
                return Results.Problem("Este registro cambió en otro dispositivo. Tu versión sigue guardada en el teléfono.", statusCode: 409);
        }
        var result = await next(invocation);
        var status = (result as IStatusCodeHttpResult)?.StatusCode ?? 200;
        if (status is < 200 or >= 300)
            return result;
        db.Add(new OfflineWrite
        {
            UserId = db.CurrentUserId,
            Id = id,
            RequestHash = hash,
            Status = status,
            Response = JsonSerializer.Serialize((result as IValueHttpResult)?.Value, json)
        });
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    private static async Task<object?> Current(
        IRitmoSession db,
        string path,
        CancellationToken ct)
    {
        var parts = path.Split('/');
        var key = parts[^1];
        var kind = parts[2];
        if (kind == "profile")
            return await db.Offline.GetProfileSnapshotAsync(ct);
        if (DateOnly.TryParseExact(key, "yyyy-MM-dd", out var day))
            return kind switch
            {
                "steps" => await db.Offline.GetStepsSnapshotAsync(ct, day),
                "water" => await db.Offline.GetWaterSnapshotAsync(ct, day),
                "water-goals" => await db.Offline.GetWaterGoalSnapshotAsync(ct, day),
                "weights" => await db.Offline.GetWeightSnapshotAsync(ct, day),
                "wellness" => await db.Offline.GetWellnessSnapshotAsync(ct, day),
                "goals" => await db.Offline.GetGoalSnapshotAsync(ct, day),
                _ => null
            };
        if (!Guid.TryParse(key, out var id))
            return null;
        return kind == "meals"
        ? await db.Offline.GetMealSnapshotAsync(ct, id)
        : await db.Offline.GetWorkoutSnapshotAsync(ct, id);
    }

    private static string Fingerprint(JsonElement value)
    {
        using var stream = new MemoryStream();
        using (var writer = new Utf8JsonWriter(stream, new JsonWriterOptions { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping }))
            Write(writer, value);
        return Convert.ToHexString(SHA256.HashData(stream.ToArray()));
    }

    private static void Write(Utf8JsonWriter writer, JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Object)
        {
            writer.WriteStartObject();
            foreach (var item in value.EnumerateObject()
                .OrderBy(p => p.Name, StringComparer.Ordinal))
            {
                writer.WritePropertyName(item.Name);
                Write(writer, item.Value);
            }
            writer.WriteEndObject();
        }
        else if (value.ValueKind == JsonValueKind.Array)
        {
            writer.WriteStartArray();
            foreach (var item in value.EnumerateArray())
                Write(writer, item);
            writer.WriteEndArray();
        }
        else if (value.ValueKind == JsonValueKind.Number && value.TryGetDecimal(out var number))
            writer.WriteRawValue(number.ToString("G29", CultureInfo.InvariantCulture));
        else if (value.ValueKind == JsonValueKind.String)
            writer.WriteRawValue(JsonSerializer.Serialize(value.GetString(), TextJson));
        else
            value.WriteTo(writer);
    }
}

