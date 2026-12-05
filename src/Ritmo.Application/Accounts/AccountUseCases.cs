using System.Security.Cryptography;
using System.Text;
namespace Ritmo.Application.Accounts;

public sealed class AccountUseCases(IRitmoSession session, IPasswordService hasher)
{

    public async Task<UseCaseResult> ChangePassword(
        PasswordChange input,
        Guid id,
        CancellationToken ct)
    {
        if (input.CurrentPassword is not { Length: > 0 and <= 128 })
            return UseCaseResult.Failure(FailureKind.Validation, "Ingresá tu contraseña actual.");
        if (input.NewPassword is not { Length: >= 10 and <= 128 } || string.IsNullOrWhiteSpace(input.NewPassword))
            return UseCaseResult.Failure(FailureKind.Validation, "La nueva contraseña debe tener entre 10 y 128 caracteres.");
        if (input.NewPassword != input.ConfirmPassword)
            return UseCaseResult.Failure(FailureKind.Validation, "La confirmación no coincide con la nueva contraseña.");
        var account = await session.Accounts.FindAccountAsync(ct, id);
        if (account?.PasswordHash is null)
            return UseCaseResult.Failure(FailureKind.Unauthenticated, "Volvé a iniciar sesión.");
        if (!hasher.Verify(account, input.CurrentPassword))
            return UseCaseResult.Failure(FailureKind.Validation, "La contraseña actual no es correcta.");
        if (input.CurrentPassword == input.NewPassword)
            return UseCaseResult.Failure(FailureKind.Validation, "Elegí una contraseña distinta de la actual.");
        var previousHash = account.PasswordHash;
        account.PasswordHash = hasher.Hash(account, input.NewPassword);
        var changed = await session.Accounts.CompareExchangePasswordAsync(ct, id, account, previousHash);
        return changed == 1 ? UseCaseResult.Ok(account)
        : UseCaseResult.Failure(FailureKind.Conflict, "Tu contraseña cambió desde que abriste esta pantalla. Volvé a iniciar sesión.");
    }

    public async Task<UseCaseResult> Status(
        Guid id,
        bool isLocal,
        CancellationToken ct)
    {
        if (id != Guid.Empty)
        {
            var account = await session.Accounts.FindInitializedAccountAsync(ct, id);
            if (account is not null)
                return UseCaseResult.Ok(new
                {
                    user = new
                    {
                        account.Id,
                        account.Username
                    }
                });
        }
        var needsSetup = !await OwnerReady(ct);
        return UseCaseResult.Ok(new
        {
            needsSetup,
            canSetup = needsSetup && isLocal
        });
    }

    public async Task<UseCaseResult> Setup(Credentials input, CancellationToken ct)
    {

        if (!ValidCredentials(input, out var username))
            return InvalidCredentials();

        var owner = new Account { Id = Account.OriginalOwnerId, Username = username, NormalizedUsername = username.ToUpperInvariant() };
        var hash = hasher.Hash(owner, input.Password!);
        owner.PasswordHash = hash;
        var changed = await session.Accounts.InitializeOwnerAsync(ct, owner, hash);
        return changed == 1 ? UseCaseResult.Ok(owner) : UseCaseResult.Failure(FailureKind.Conflict, "La primera cuenta ya está configurada.");
    }

    public async Task<UseCaseResult> Register(Credentials input, CancellationToken ct)
    {
        if (!ValidCredentials(input, out var username))
            return InvalidCredentials();
        if (!await OwnerReady(ct))
            return UseCaseResult.Failure(FailureKind.Conflict, "Primero configurá la cuenta inicial desde la PC.");

        var account = new Account { Username = username, NormalizedUsername = username.ToUpperInvariant() };
        if (await session.Accounts.UsernameExistsAsync(ct, account))
            return UseCaseResult.Failure(FailureKind.Conflict, "Ese usuario ya está en uso.");
        account.PasswordHash = hasher.Hash(account, input.Password!);
        session.Add(account);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(account);
    }

    public async Task<UseCaseResult> Login(Credentials input, CancellationToken ct)
    {
        if (!ValidCredentials(input, out var username))
            return InvalidLogin();
        var key = username.ToUpperInvariant();
        var account = await session.Accounts.FindByUsernameAsync(ct, key);
        if (account is null || !hasher.Verify(account, input.Password!))
            return InvalidLogin();
        return UseCaseResult.Ok(account);
    }

    private static bool ValidCredentials(Credentials input, out string username)
    {
        username = input.Username?.Trim() ?? "";
        return username.Length is >= 3 and <= 32 && username.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_')

            && input.Password is { Length: >= 10 and <= 128 }
            && !string.IsNullOrWhiteSpace(input.Password);
    }

    private Task<bool> OwnerReady(CancellationToken ct) =>
    session.Accounts.IsOwnerInitializedAsync(ct);

    private static UseCaseResult InvalidCredentials()
    {
        return UseCaseResult.Failure(FailureKind.Validation,
            "Usá un usuario de 3 a 32 letras, números, puntos, guiones o guiones bajos y una contraseña de al menos 10 caracteres.");
    }
    private static UseCaseResult InvalidLogin() => UseCaseResult.Failure(FailureKind.Unauthenticated, "El usuario o la contraseña no coinciden.");

    public static string PasswordVersion(string hash) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(hash)));

    public async Task<bool> IsSessionCurrent(Guid id, string? version, CancellationToken ct)
    {
        var hash = await session.Accounts.GetPasswordHashAsync(ct, id);
        return hash is not null && version == PasswordVersion(hash);
    }
}

