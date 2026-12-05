using System.Net;
using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
namespace Ritmo.Api.Authentication;

public static class AccountAccess
{
    private const string PasswordVersionClaim = "ritmo:password-version";

    public static void MapAccountAccess(this WebApplication app)
    {
        var access = app.MapGroup("/api/access");
        access.MapGet("", Status);
        access.MapPost("/setup", Setup).RequireRateLimiting("login");
        access.MapPost("/register", Register).RequireRateLimiting("login");
        access.MapPost("/login", Login).RequireRateLimiting("login");
        var security = access.MapGroup("").AddEndpointFilter(async (invocation, next) =>
            {
                var context = invocation.HttpContext;
                if (context.User.Identity?.IsAuthenticated != true
                    ||
                !Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
                    return Results.Problem("Iniciá sesión para administrar tu cuenta.", statusCode: 401);
                if (context.Request.Headers.TryGetValue("X-Ritmo-Account", out var expected)
                    &&
                (!Guid.TryParse(expected, out var expectedId) || expectedId != userId))
                    return Results.Problem("Cambió la cuenta activa. Volvé a abrir tu diario.", statusCode: 401);
                try
                {
                    if (HttpMethods.IsPost(context.Request.Method))
                        await context.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(context);
                    return await next(invocation);
                }
                catch (AntiforgeryValidationException)
                {
                    return Results.Problem("Volvé a abrir Mi cuenta e intentá de nuevo.", statusCode: 403);
                }
            });
        security.MapGet(
            "/security",
            (HttpContext context, IAntiforgery antiforgery) =>
            Results.Ok(new
            {
                csrfToken = antiforgery.GetAndStoreTokens(context).RequestToken
            }));
        security.MapPost("/password", ChangePassword).RequireRateLimiting("password");
        access.MapPost(
            "/logout",
            async (HttpContext context, IRitmoSession session, Ritmo.Application.Notifications.NotificationUseCases notifications) =>
            {
                if (Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var userId)
                    && Guid.TryParse(context.Request.Headers["X-Ritmo-Device"], out var deviceId))
                {
                    session.CurrentUserId = userId;
                    await notifications.Disconnect(deviceId, context.RequestAborted);
                }
                await context.SignOutAsync();
                return Results.NoContent();
            });
    }

    private static bool IsLocal(HttpContext context)
    {
        var address = context.Connection.RemoteIpAddress;
        var host = context.Request.Host.Host.Trim('[', ']');
        return address is not null && IPAddress.IsLoopback(address.IsIPv4MappedToIPv6 ? address.MapToIPv4() : address)

            && (host.Equals("localhost", StringComparison.OrdinalIgnoreCase)

            || IPAddress.TryParse(host, out var ip) && IPAddress.IsLoopback(ip));
    }

    private static async Task<IResult> SignIn(HttpContext context, Account account)
    {
        var identity = new ClaimsIdentity([new Claim(ClaimTypes.NameIdentifier, account.Id.ToString()),
                new Claim(ClaimTypes.Name, account.Username), new Claim(PasswordVersionClaim, AccountUseCases.PasswordVersion(account.PasswordHash!))],
            CookieAuthenticationDefaults.AuthenticationScheme);
        await context.SignInAsync(CookieAuthenticationDefaults.AuthenticationScheme, new ClaimsPrincipal(identity),
            new AuthenticationProperties { IsPersistent = true, AllowRefresh = true });
        return Results.NoContent();
    }

    public static async Task ValidateSession(CookieValidatePrincipalContext context)
    {
        if (Guid.TryParse(context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier), out var id))
        {
            var accounts = context.HttpContext.RequestServices.GetRequiredService<AccountUseCases>();
            if (await accounts.IsSessionCurrent(id, context.Principal?.FindFirstValue(PasswordVersionClaim), context.HttpContext.RequestAborted))
                return;
        }
        context.RejectPrincipal();
        await context.HttpContext.SignOutAsync(CookieAuthenticationDefaults.AuthenticationScheme);
    }
    private static Task<IResult> Status(
        HttpContext context,
        AccountUseCases accounts,
        CancellationToken ct)
    {
        return accounts.Status(Guid.TryParse(context.User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : Guid.Empty, IsLocal(context), ct).ToHttpResultAsync();
    }
    private static async Task<IResult> CompleteSignIn(HttpContext context, Task<UseCaseResult> pending)
    {
        var result = await pending;
        return result.IsSuccess && result.Value is Account account ? await SignIn(context, account) : result.ToHttpResult();
    }
    private static Task<IResult> Login(
        Credentials input,
        HttpContext context,
        AccountUseCases accounts,
        CancellationToken ct)
    {
        return CompleteSignIn(context, accounts.Login(input, ct));
    }
    private static Task<IResult> Register(
        Credentials input,
        HttpContext context,
        AccountUseCases accounts,
        CancellationToken ct)
    {
        return CompleteSignIn(context, accounts.Register(input, ct));
    }
    private static Task<IResult> Setup(
        Credentials input,
        HttpContext context,
        AccountUseCases accounts,
        CancellationToken ct)
    {
        return IsLocal(context) ? CompleteSignIn(context, accounts.Setup(input, ct)) : Task.FromResult(Results.Problem("Configurá la primera cuenta desde la PC donde corre Ritmo.", statusCode: 403));
    }
    private static Task<IResult> ChangePassword(
        PasswordChange input,
        HttpContext context,
        AccountUseCases accounts,
        CancellationToken ct)
    {
        return CompleteSignIn(context, accounts.ChangePassword(input, Guid.Parse(context.User.FindFirstValue(ClaimTypes.NameIdentifier)!), ct));
    }
}

