using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Diagnostics;
namespace Ritmo.Api.Configuration;

internal static class ServiceConfiguration
{
    public static void AddRitmoBackend(this WebApplicationBuilder builder)
    {
        builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 128 * 1024);
        var connection = builder.Configuration.GetConnectionString("Ritmo")
        ?? throw new InvalidOperationException("Falta la conexión ConnectionStrings:Ritmo.");
        builder.Services.AddInfrastructure(connection);
        builder.Services.AddNotifications(builder.Configuration);
        builder.Services.AddPersistentProtection(connection);
        builder.Services.AddAntiforgery(options =>
            {
                options.HeaderName = "X-Ritmo-CSRF";
                options.Cookie.SameSite = SameSiteMode.Strict;
                options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
            });
        builder.Services.AddScoped<ConnectImportUseCases>();
        builder.Services.AddScoped<ConnectReadUseCases>();
        builder.Services.AddSingleton(new ConnectSettings(builder.Configuration["Connect:TimeZone"] ?? "America/Montevideo"));
        builder.Services.AddScoped<NutritionUseCases>();
        builder.Services.AddScoped<MealPlanningUseCases>();
        builder.Services.AddScoped<MealPlanningUseCases>();
        builder.Services.AddScoped<TrainingUseCases>();
        builder.Services.AddScoped<WellnessUseCases>();
        builder.Services.AddScoped<GoalUseCases>();
        builder.Services.AddScoped<ReportingQueries>();
        builder.Services.AddScoped<AccountUseCases>();
        builder.Services.AddScoped<SocialUseCases>();
        builder.Services.AddScoped<DeleteRecordUseCase>();


        builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
            {
                options.Cookie.Name = "Ritmo.Account";
                options.Cookie.HttpOnly = true;
                options.Cookie.SameSite = SameSiteMode.Strict;
                options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
                options.ExpireTimeSpan = TimeSpan.FromDays(90);
                options.SlidingExpiration = true;
                options.Events.OnValidatePrincipal = AccountAccess.ValidateSession;
            });
        builder.Services.AddRateLimiter(options =>
            {
                options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
                options.AddPolicy("notifications", context => RateLimitPartition.GetFixedWindowLimiter(
                    context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.Connection.RemoteIpAddress?.ToString() ?? "local",
                    _ => new FixedWindowRateLimiterOptions { PermitLimit = 90, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
                options.AddPolicy("notification-job", context => RateLimitPartition.GetFixedWindowLimiter(
                    "notification-job", _ => new FixedWindowRateLimiterOptions { PermitLimit = 4, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
                options.AddPolicy("login", context => RateLimitPartition.GetFixedWindowLimiter(
                        context.Connection.RemoteIpAddress?.ToString() ?? "local", _ => new FixedWindowRateLimiterOptions
                        {
                            PermitLimit = 8,
                            Window = TimeSpan.FromMinutes(1),
                            QueueLimit = 0
                        }));
                options.AddPolicy("password", context => RateLimitPartition.GetFixedWindowLimiter(
                        context.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? context.Connection.RemoteIpAddress?.ToString() ?? "local",
                        _ => new FixedWindowRateLimiterOptions { PermitLimit = 10, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
                foreach (var (name, maximum) in new[] { ("connect-browser", 40), ("connect-mcp", 120), ("connect-oauth", 30), ("social-browser", 60) })
                    options.AddPolicy(name, context => RateLimitPartition.GetFixedWindowLimiter(
                            context.User.FindFirstValue(ClaimTypes.NameIdentifier) ??
                            context.User.FindFirstValue("sub") ?? context.Connection.RemoteIpAddress?.ToString() ?? "local",
                            _ => new FixedWindowRateLimiterOptions { PermitLimit = maximum, Window = TimeSpan.FromMinutes(1), QueueLimit = 0 }));
            });

        ConnectOAuth.Add(builder);
    }
}

