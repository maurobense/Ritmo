using System.Text.Json.Serialization;
namespace Ritmo;

public class HiddenFood : IUserRecord
{
    public Guid UserId
    {
        get; set;
    }
    public required string FoodKey
    {
        get; set;
    }
}

