using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Ritmo.Application.Notifications;

namespace Ritmo.Infrastructure.Notifications;

public sealed class NotificationRunner(IServiceScopeFactory scopes, TimeProvider clock, ILogger<NotificationRunner> logger)
{
    public async Task<int> Run(CancellationToken cancellationToken)
    {
        using var budget = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        budget.CancelAfter(TimeSpan.FromSeconds(45));
        var ct = budget.Token;
        var processed = 0;
        await using var discovery = scopes.CreateAsyncScope();
        var users = await discovery.ServiceProvider.GetRequiredService<INotificationRepository>().DueUsers(clock.GetUtcNow(), ct);
        foreach (var user in users)
        {
            if (ct.IsCancellationRequested)
                break;
            await using var scope = scopes.CreateAsyncScope();
            var session = scope.ServiceProvider.GetRequiredService<IRitmoSession>();
            session.CurrentUserId = user;
            try
            {
                var jobs = scope.ServiceProvider.GetRequiredService<NotificationJobs>();
                await jobs.Evaluate(ct);
                await jobs.Deliver(ct);
                await scope.ServiceProvider.GetRequiredService<INotificationRepository>().Cleanup(clock.GetUtcNow(), ct);
                processed++;
            }
            catch (OperationCanceledException) when (ct.IsCancellationRequested) { break; }
            catch (Exception error)
            {
                // Do not log exception messages: push-service errors can contain subscription keys/endpoints.
                logger.LogWarning("Notification task failed ({FailureType}); it will be retried.", error.GetType().Name);
            }
        }
        return processed;
    }
}

internal sealed class NotificationWorker(NotificationRunner runner, NotificationOptions options, ILogger<NotificationWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        if (!options.WorkerEnabled)
            return;
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(5));
        do
        {
            try
            {
                await runner.Run(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { return; }
            catch (Exception error) { logger.LogWarning("Notification scheduler unavailable ({FailureType}).", error.GetType().Name); }
        } while (await timer.WaitForNextTickAsync(stoppingToken));
    }
}
