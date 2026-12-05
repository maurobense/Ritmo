using Microsoft.AspNetCore.Identity;

namespace Ritmo.Infrastructure.Authentication;

internal sealed class IdentityPasswordService(IPasswordHasher<Account> hasher) : IPasswordService
{
    public string Hash(Account account, string password) => hasher.HashPassword(account, password);
    public bool Verify(Account account, string password)
    {
        return account.PasswordHash is not null
            &&
        hasher.VerifyHashedPassword(account, account.PasswordHash, password) != PasswordVerificationResult.Failed;
    }
}

