using System.Text.Json;
using Microsoft.AspNetCore.Antiforgery;


namespace Ritmo.Api.Connect;

public static class ConnectEndpoints
{
    public static void MapConnect(this RouteGroupBuilder api)
    {
        var connect = api.MapGroup("/connect").RequireRateLimiting("connect-browser");
        connect.AddEndpointFilter(async (invocation, next) =>
            {
                var context = invocation.HttpContext;
                try
                {
                    if (!HttpMethods.IsGet(context.Request.Method))
                        await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
                    return await next(invocation);
                }
                catch (AntiforgeryValidationException)
                {
                    return Results.Problem("Actualizá la pantalla de Ritmo Connect e intentá de nuevo.", statusCode: 403);
                }
                catch (JsonException)
                {
                    return Results.Problem("El JSON no coincide con el contrato de Ritmo. Revisá la versión, los nombres de los campos y los números.", statusCode: 400);
                }
                catch (ApplicationProblem problem) { return Results.Problem(problem.Message, statusCode: problem.Kind.ToHttpStatusCode()); }
            });
        connect.MapGet(
            "",
            async (HttpContext context, IRitmoSession db, ConnectImportUseCases records, ConnectReadUseCases queries, IAntiforgery antiforgery, CancellationToken ct) =>
            {
                var settings = context.RequestServices.GetService<ConnectOAuth>();
                var grants = context.RequestServices.GetService<ConnectGrants>();
                return Results.Ok(new
                {
                    mcpUrl = settings?.Resource,
                    connections = grants is null ? [] : await grants.List(db.CurrentUserId, ct),
                    history = await records.History(ct),
                    csrfToken = antiforgery.GetAndStoreTokens(context).RequestToken,
                    supportedKinds = new[] { "meal", "training", "cardio", "steps", "weight", "wellness",
                        "routine", "load", "food", "recipe", "profile", "goal" },
                    routinePlans = await queries.RoutineSummaries(ct),
                    exportPrompt = await records.ExportPrompt(ct)
                });
            });
        connect.MapPost(
            "/preview",
            async (JsonElement input, ConnectImportUseCases records, CancellationToken ct) =>
            Results.Ok(await records.Preview(ConnectImportUseCases.Parse<ConnectFile>(input), null, null, ct)));
        connect.MapGet(
            "/review/{id:guid}",
            async (Guid id, ConnectImportUseCases records, CancellationToken ct) =>
            Results.Ok(await records.Review(id, ct)));
        connect.MapPost(
            "/confirm/{id:guid}",
            async (Guid id, ConnectImportUseCases records, CancellationToken ct) =>
            Results.Ok(await records.Confirm(id, ct)));
        connect.MapPost("/undo/{id:guid}", async (Guid id, ConnectImportUseCases records, CancellationToken ct) =>
            Results.Ok(await records.Undo(id, ct)));
        connect.MapPost(
            "/revoke/{id}",
            async (string id, HttpContext context, IRitmoSession db, CancellationToken ct) =>
            {
                var grants = context.RequestServices.GetService<ConnectGrants>();
                if (!Guid.TryParse(id, out _) || grants == null || !await grants.Revoke(db.CurrentUserId, id, ct))
                    return Results.Problem("No se encontró esta conexión activa.", statusCode: 404);
                return Results.NoContent();
            });
    }
}

