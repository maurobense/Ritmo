using Microsoft.AspNetCore.Antiforgery;
namespace Ritmo.Api.Endpoints;

public static class SocialEndpoints
{

    public static void MapSocial(this RouteGroupBuilder api)
    {
        var social = api.MapGroup("/social").RequireRateLimiting("social-browser");
        social.AddEndpointFilter(async (invocation, next) =>
            {
                try
                {
                    if (!HttpMethods.IsGet(invocation.HttpContext.Request.Method))
                        await invocation.HttpContext.RequestServices.GetRequiredService<IAntiforgery>().ValidateRequestAsync(invocation.HttpContext);
                    return await next(invocation);
                }
                catch (AntiforgeryValidationException) { return Results.Problem("Volvé a abrir esta sección e intentá de nuevo.", statusCode: 403); }
                catch (ApplicationProblem error) { return Results.Problem(error.Message, statusCode: error.Kind.ToHttpStatusCode()); }
            });
        social.MapGet(
            "",
            (HttpContext context, IAntiforgery csrf, SocialUseCases useCase, CancellationToken ct) => useCase.Overview(csrf.GetAndStoreTokens(context).RequestToken, ct).ToHttpResultAsync());
        social.MapGet("/activity", (SocialUseCases useCase, CancellationToken ct) => useCase.Activity(ct).ToHttpResultAsync());
        social.MapPost(
            "/shares/seen",
            (SeenInput input, SocialUseCases useCase, CancellationToken ct) => useCase.MarkSeen(input, ct).ToHttpResultAsync());
        social.MapPost(
            "/friends",
            (FriendInput input, SocialUseCases useCase, CancellationToken ct) => useCase.RequestFriend(input, ct).ToHttpResultAsync());
        social.MapPost(
            "/friends/{id:guid}/accept",
            (Guid id, SocialUseCases useCase, CancellationToken ct) => useCase.AcceptFriend(id, ct).ToHttpResultAsync());
        social.MapDelete(
            "/friends/{id:guid}",
            (Guid id, SocialUseCases useCase, CancellationToken ct) => useCase.RemoveFriend(id, ct).ToHttpResultAsync());
        social.MapPost(
            "/recipes/{id:guid}/share",
            (Guid id, ShareInput input, SocialUseCases useCase, CancellationToken ct) => useCase.ShareRecipe(id, input, ct).ToHttpResultAsync());
        social.MapGet(
            "/community",
            (string? query, int? page, SocialUseCases useCase, CancellationToken ct) => useCase.Community(query, page, ct).ToHttpResultAsync());
        social.MapPost(
            "/community/{id:guid}/copy",
            (Guid id, SocialUseCases useCase, CancellationToken ct) => useCase.CopyPublic(id, ct).ToHttpResultAsync());
        social.MapPost(
            "/shares/{id:guid}/copy",
            (Guid id, SocialUseCases useCase, CancellationToken ct) => useCase.CopyShared(id, ct).ToHttpResultAsync());
    }
}

