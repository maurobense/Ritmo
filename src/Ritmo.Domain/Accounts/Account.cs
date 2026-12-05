using System.Text.Json.Serialization;
namespace Ritmo;

public class Account
{
    public static readonly Guid OriginalOwnerId = new("00000000-0000-4000-8000-000000000001");
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Username
    {
        get; set;
    }
    public required string NormalizedUsername
    {
        get; set;
    }
    public string? PasswordHash
    {
        get; set;
    }
}

