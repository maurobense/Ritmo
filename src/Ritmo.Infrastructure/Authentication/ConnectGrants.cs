using System.Data;
using Microsoft.EntityFrameworkCore;
using OpenIddict.Abstractions;
using static OpenIddict.Abstractions.OpenIddictConstants;
namespace Ritmo.Infrastructure.Authentication;

public sealed class ConnectGrants(
    RitmoDb db,
    IOpenIddictAuthorizationManager authorizations,
    IOpenIddictTokenManager tokens) : IConnectGrants
{
    public async Task<object[]> List(Guid userId, CancellationToken ct)
    {
        var result = new List<object>();
        var grants = new List<object>();
        await foreach (var authorization in authorizations.FindBySubjectAsync(userId.ToString("D"), ct))
            if (await authorizations.HasStatusAsync(authorization, Statuses.Valid, ct))
                grants.Add(authorization);
        foreach (var authorization in grants)
        {
            var id = (await authorizations.GetIdAsync(authorization, ct))!;
            await foreach (var token in tokens.FindByAuthorizationIdAsync(id, ct))
            {
                var type = await tokens.GetTypeAsync(token, ct);
                if (type is not (TokenTypeIdentifiers.AccessToken or TokenTypeIdentifiers.RefreshToken)

                    || !await tokens.HasStatusAsync(token, Statuses.Valid, ct)

                    || await tokens.GetExpirationDateAsync(token, ct) <= DateTimeOffset.UtcNow)
                    continue;
                result.Add(new
                {
                    id,
                    scopes = await authorizations.GetScopesAsync(authorization, ct),
                    createdAt = await authorizations.GetCreationDateAsync(authorization, ct)
                });
                break;
            }
        }
        return result.ToArray();
    }

    public async Task<bool> Revoke(
        Guid userId,
        string id,
        CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await db.Database.ExecuteSqlInterpolatedAsync($"DECLARE @result int; EXEC @result = sp_getapplock @Resource = {$"Ritmo.Connect.{db.CurrentUserId:D}"}, @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 8000; IF @result < 0 THROW 51001, 'Ritmo Connect account lock was not acquired.', 1;", ct);
        var authorization = await authorizations.FindByIdAsync(id, ct);
        var revoked = authorization is not null && await authorizations.GetSubjectAsync(authorization, ct) == userId.ToString("D")

            && (await authorizations.HasStatusAsync(authorization, Statuses.Revoked, ct)
            || await authorizations.TryRevokeAsync(authorization, ct));
        await transaction.CommitAsync(ct);
        return revoked;
    }

    public async Task<bool> IsActive(
        Guid userId,
        string id,
        CancellationToken ct)
    {
        var authorization = await authorizations.FindByIdAsync(id, ct);
        return authorization is not null && await authorizations.GetSubjectAsync(authorization, ct) == userId.ToString("D")

            && await authorizations.HasStatusAsync(authorization, Statuses.Valid, ct);
    }
}

