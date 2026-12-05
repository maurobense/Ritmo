using System.Text.Json.Serialization;
namespace Ritmo;

public interface IUserRecord
{
    Guid UserId
    {
        get; set;
    }
}

