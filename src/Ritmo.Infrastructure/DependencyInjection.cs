using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Configuration;
using Ritmo.Application.Notifications;
using Ritmo.Infrastructure.Notifications;

namespace Ritmo.Infrastructure;

public static class InfrastructureServices
{
    public static IServiceCollection AddNotifications(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddSingleton(configuration.GetSection("Notifications").Get<NotificationOptions>() ?? new());
        services.AddSingleton(TimeProvider.System);
        services.AddScoped<INotificationRepository, EfNotificationRepository>();
        services.AddScoped<NotificationUseCases>();
        services.AddScoped<NotificationJobs>();
        services.AddSingleton<NotificationRunner>();
        services.AddHttpClient<IPushSender, StandardWebPushSender>(client => client.Timeout = TimeSpan.FromSeconds(10))
            .RemoveAllLoggers()
            .ConfigurePrimaryHttpMessageHandler(() => new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false });
        // The encrypted payload and endpoint are never included in framework HTTP logs.
        services.AddHostedService<NotificationWorker>();
        return services;
    }

    public static void ConfigureOpenIddictStore(OpenIddictCoreBuilder options)
    {
        options.DisableEntityCaching();
        options.UseEntityFrameworkCore().UseDbContext<RitmoDb>();
    }

    public static IServiceCollection AddInfrastructure(this IServiceCollection services, string connectionString)
    {
        services.AddDbContext<RitmoDb>(options => options.UseSqlServer(connectionString));
        services.AddScoped<IRitmoSession, EfRitmoSession>();
        services.AddScoped<IReportingRepository, EfReportingRepository>();
        services.AddScoped<IWellnessRepository, EfWellnessRepository>();
        services.AddScoped<INutritionRepository, EfNutritionRepository>();
        services.AddScoped<ITrainingRepository, EfTrainingRepository>();
        services.AddScoped<IGoalsRepository, EfGoalsRepository>();
        services.AddScoped<IConnectRepository, EfConnectRepository>();
        services.AddScoped<IAccountsRepository, EfAccountsRepository>();
        services.AddScoped<ISocialRepository, EfSocialRepository>();
        services.AddScoped<IConnectReadRepository, EfConnectReadRepository>();
        services.AddScoped<IFoodCatalogRepository, EfFoodCatalogRepository>();
        services.AddScoped<IMealRecipesRepository, EfMealRecipesRepository>();
        services.AddScoped<IOfflineRepository, EfOfflineRepository>();
        services.AddScoped<IPasswordHasher<Account>, PasswordHasher<Account>>();
        services.Configure<PasswordHasherOptions>(options => options.IterationCount = 210_000);
        services.AddScoped<IPasswordService, IdentityPasswordService>();
        return services;
    }
}

