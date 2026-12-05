using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Diagnostics;
namespace Ritmo.Api.Configuration;

internal static class PipelineConfiguration
{
    public static void UseRitmoBackend(this WebApplication app)
    {
        var connectOAuth = app.Services.GetService<ConnectOAuth>();
        app.UseExceptionHandler(error => error.Run(async context =>
                {
                    var exception = context.Features.Get<IExceptionHandlerFeature>()?.Error;
                    var failure = PersistenceFailures.Classify(exception);
                    var response = failure switch
                    {
                        PersistenceFailure.Conflict => Results.Problem("Los datos cambiaron. Actualizá la página e intentá de nuevo.", statusCode: 409),
                        PersistenceFailure.Unavailable => Results.Problem("No se pudo acceder a SQL Server. Revisá la conexión y la migración de Ritmo.", statusCode: 503),
                        _ => Results.Problem("Ocurrió un error al procesar el registro.", statusCode: 500)
                    };
                    await response.ExecuteAsync(context);
                }));
        app.UseDefaultFiles();
        app.UseStaticFiles(new StaticFileOptions
        {
            OnPrepareResponse = context => context.Context.Response.Headers.CacheControl = "no-cache"
        });
        connectOAuth?.Guard(app);
        if (connectOAuth is not null)
            app.UseWhen(context => context.Request.Path.StartsWithSegments("/connect/oauth"), branch => branch.UseRateLimiter());
        app.UseAuthentication();
        if (connectOAuth is not null)
            app.UseAuthorization();
        app.UseWhen(context => !context.Request.Path.StartsWithSegments("/connect/oauth"), branch => branch.UseRateLimiter());
        app.Use(async (context, next) =>
            {
                if (context.Request.Path.StartsWithSegments("/api"))
                {
                    context.Response.Headers.CacheControl = "no-store";
                    if (context.Request.Headers.ContainsKey("X-Ritmo-Operation"))
                        context.Request.EnableBuffering();
                }
                await next();
            });

        app.MapAccountAccess();

        var api = app.MapGroup("/api").AddEndpointFilter(async (invocation, next) =>
            {
                var context = invocation.HttpContext;
                if (context.User.Identity?.IsAuthenticated != true
                    ||
                !Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
                    || userId == Guid.Empty)
                    return Results.Problem("Iniciá sesión para entrar a tu diario.", statusCode: 401);
                if (context.Request.Headers.TryGetValue("X-Ritmo-Account", out var expected)
                    &&
                (!Guid.TryParse(expected.ToString(), out var expectedId) || expectedId != userId))
                    return Results.Problem("Cambió la cuenta activa. Volvé a abrir tu diario.", statusCode: 401);

                context.RequestServices.GetRequiredService<IRitmoSession>().CurrentUserId = userId;
                return await next(invocation);
            });
        api.AddEndpointFilter(OfflineWrites.Handle);
        api.MapGet("/offline-status", () => Results.Ok(new { version = 1 }));
        api.MapReporting();
        api.MapWellness();
        api.MapNutrition();
        api.MapTraining();
        api.MapGoals();
        api.MapConnect();
        api.MapSocial();
        api.MapNotifications();
        app.MapNotificationJob();
        connectOAuth?.Map(app);
    }
}

