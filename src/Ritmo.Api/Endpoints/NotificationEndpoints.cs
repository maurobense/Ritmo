using Microsoft.AspNetCore.Antiforgery;
using System.Security.Cryptography;
using System.Text;
using Ritmo.Application.Notifications;
using Ritmo.Infrastructure.Notifications;

namespace Ritmo.Api.Endpoints;

public static class NotificationEndpoints
{
    public static void MapNotifications(this RouteGroupBuilder api)
    {
        var group = api.MapGroup("/notifications").RequireRateLimiting("notifications");
        group.AddEndpointFilter(async (invocation, next) =>
        {
            try
            {
                if (!HttpMethods.IsGet(invocation.HttpContext.Request.Method))
                    await invocation.HttpContext.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(invocation.HttpContext);
                return await next(invocation);
            }
            catch (AntiforgeryValidationException) { return Results.Problem("Volvé a abrir Notificaciones e intentá de nuevo.", statusCode: 403); }
        });
        group.MapGet("", (HttpContext context, IAntiforgery csrf, NotificationUseCases useCase, CancellationToken ct) =>
            useCase.Overview(csrf.GetAndStoreTokens(context).RequestToken, ct).ToHttpResultAsync());
        group.MapGet("/activity", (NotificationUseCases useCase, CancellationToken ct) => useCase.Activity(ct).ToHttpResultAsync());
        group.MapPut("/settings", (NotificationSettingsInput input, NotificationUseCases useCase, CancellationToken ct) => useCase.SaveSettings(input, ct).ToHttpResultAsync());
        group.MapPost("/subscriptions", (SubscriptionInput input, NotificationUseCases useCase, CancellationToken ct) => useCase.Subscribe(input, ct).ToHttpResultAsync());
        group.MapDelete("/subscriptions/{id:guid}", (Guid id, NotificationUseCases useCase, CancellationToken ct) => useCase.RemoveDevice(id, ct).ToHttpResultAsync());
        group.MapGet("/inbox", (int? take, DateTimeOffset? before, NotificationUseCases useCase, CancellationToken ct) => useCase.Inbox(take, before, ct).ToHttpResultAsync());
        group.MapPost("/read", (NotificationReadInput input, NotificationUseCases useCase, CancellationToken ct) => useCase.Read(input, ct).ToHttpResultAsync());
        group.MapDelete("/inbox/{id:guid}", (Guid id, NotificationUseCases useCase, CancellationToken ct) => useCase.Hide(id, ct).ToHttpResultAsync());
        group.MapGet("/reports", (bool? includeComparisons, NotificationUseCases useCase, CancellationToken ct) => useCase.Reports(ct, includeComparisons ?? false).ToHttpResultAsync());
        group.MapGet("/deliveries", (NotificationUseCases useCase, CancellationToken ct) => useCase.History(ct).ToHttpResultAsync());
        group.MapPost("/test", (DeviceInput input, NotificationUseCases useCase, CancellationToken ct) => useCase.Test(input.DeviceId, ct).ToHttpResultAsync());
        group.MapPut("/rest", (RestTimerInput input, NotificationUseCases useCase, CancellationToken ct) => useCase.Rest(input, ct).ToHttpResultAsync());
    }

    public static void MapNotificationJob(this WebApplication app)
    {
        // For hosts that suspend an idle IIS app: a trusted scheduler wakes and executes the same persisted jobs.
        app.MapPost("/internal/jobs/notifications", async (HttpContext context, NotificationOptions options, NotificationRunner runner) =>
        {
            var supplied = context.Request.Headers["X-Ritmo-Job-Key"].ToString();
            if (options.SchedulerToken is not { Length: >= 32 } || supplied.Length > 256
                || !CryptographicOperations.FixedTimeEquals(SHA256.HashData(Encoding.UTF8.GetBytes(supplied)), SHA256.HashData(Encoding.UTF8.GetBytes(options.SchedulerToken))))
                return Results.Unauthorized();
            var users = await runner.Run(context.RequestAborted);
            return Results.Ok(new
            {
                processed = users
            });
        }).RequireRateLimiting("notification-job");
    }
}
