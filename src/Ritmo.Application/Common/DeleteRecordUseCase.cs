namespace Ritmo.Application.Common;

public sealed class DeleteRecordUseCase(IRitmoSession session)
{
    public Task<UseCaseResult> Execute<TEntity>(
        Guid id,
        CancellationToken ct,
        bool cardioOnly = false) where TEntity : class
    {
        return UseCaseExecution.Delete<TEntity>(session, id, ct, cardioOnly);
    }
}

