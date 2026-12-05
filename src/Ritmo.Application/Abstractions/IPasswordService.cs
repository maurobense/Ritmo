namespace Ritmo.Application.Abstractions;

public interface IPasswordService
{
    string Hash(Account account, string password);
    bool Verify(Account account, string password);
}

