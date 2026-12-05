namespace Ritmo.Application.Abstractions.Persistence;

public interface IAccountsRepository
{
    Task<string?> GetPasswordHashAsync(CancellationToken ct, Guid id);
    Task<Account?> FindAccountAsync(CancellationToken ct, Guid id);
    Task<int> CompareExchangePasswordAsync(
        CancellationToken ct,
        Guid id,
        Account account,
        string previousHash);
    Task<Account?> FindInitializedAccountAsync(CancellationToken ct, Guid id);
    Task<int> InitializeOwnerAsync(
        CancellationToken ct,
        Account owner,
        string hash);
    Task<bool> UsernameExistsAsync(CancellationToken ct, Account account);
    Task<Account?> FindByUsernameAsync(CancellationToken ct, string key);
    Task<bool> IsOwnerInitializedAsync(CancellationToken ct);
}

