using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfAccountsRepository(RitmoDb db) : IAccountsRepository
{
    public Task<string?> GetPasswordHashAsync(CancellationToken ct, Guid id)
    {
        return db.Accounts.AsNoTracking().Where(a => a.Id == id)

            .Select(a => a.PasswordHash)
            .SingleOrDefaultAsync(ct);
    }
    public Task<Account?> FindAccountAsync(CancellationToken ct, Guid id)
    {
        return db.Accounts.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == id, ct);
    }
    public Task<int> CompareExchangePasswordAsync(
        CancellationToken ct,
        Guid id,
        Account account,
        string previousHash)
    {
        return db.Accounts
            .Where(a => a.Id == id && a.PasswordHash == previousHash)
            .ExecuteUpdateAsync(set => set.SetProperty(a => a.PasswordHash, account.PasswordHash), ct);
    }
    public Task<Account?> FindInitializedAccountAsync(CancellationToken ct, Guid id)
    {
        return db.Accounts.AsNoTracking()
            .SingleOrDefaultAsync(a => a.Id == id && a.PasswordHash != null, ct);
    }
    public Task<int> InitializeOwnerAsync(
        CancellationToken ct,
        Account owner,
        string hash)
    {
        return db.Accounts
            .Where(a => a.Id == owner.Id && a.PasswordHash == null)
            .ExecuteUpdateAsync(set => set.SetProperty(a => a.Username, owner.Username)
                .SetProperty(a => a.NormalizedUsername, owner.NormalizedUsername).SetProperty(a => a.PasswordHash, hash), ct);
    }
    public Task<bool> UsernameExistsAsync(CancellationToken ct, Account account)
    {
        return db.Accounts.AnyAsync(a => a.NormalizedUsername == account.NormalizedUsername, ct);
    }
    public Task<Account?> FindByUsernameAsync(CancellationToken ct, string key)
    {
        return db.Accounts
            .SingleOrDefaultAsync(a => a.NormalizedUsername == key && a.PasswordHash != null, ct);
    }
    public Task<bool> IsOwnerInitializedAsync(CancellationToken ct)
    {
        return db.Accounts.AnyAsync(a => a.Id == Account.OriginalOwnerId && a.PasswordHash != null, ct);
    }
}

