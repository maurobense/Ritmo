namespace Ritmo.Application.Common;

public static class UseCaseExecution
{
    public static UseCaseResult Invalid(string detail) => UseCaseResult.Failure(FailureKind.Validation, detail);
    public static UseCaseResult Missing() => UseCaseResult.Failure(FailureKind.NotFound, "El registro ya no está disponible.");
    public static async Task<UseCaseResult> Commit(
        Task<UseCaseResult> staged,
        IRitmoSession session,
        CancellationToken ct)
    {
        var result = await staged;
        if (result.IsSuccess)
            await session.SaveChangesAsync(ct);
        return result;
    }

    public static async Task<UseCaseResult> Delete<TEntity>(
        IRitmoSession session,
        Guid id,
        CancellationToken ct,
        bool cardioOnly = false)
    where TEntity : class
    {
        var changed = await session.DeleteRecordAsync<TEntity>(id, ct, cardioOnly);
        return changed == 0 ? Missing() : UseCaseResult.NoContent();
    }
}

