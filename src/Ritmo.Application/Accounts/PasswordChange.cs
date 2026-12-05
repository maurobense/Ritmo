namespace Ritmo.Application.Accounts;

public record PasswordChange(
    string? CurrentPassword,
    string? NewPassword,
    string? ConfirmPassword);

