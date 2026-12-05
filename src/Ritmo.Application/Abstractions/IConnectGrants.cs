namespace Ritmo.Application.Abstractions;

public interface IConnectGrants
{
    Task<object[]> List(Guid userId, CancellationToken ct);
    Task<bool> Revoke(
        Guid userId,
        string id,
        CancellationToken ct);
    Task<bool> IsActive(
        Guid userId,
        string id,
        CancellationToken ct);
}

