using System.Text.Json.Serialization;
namespace Ritmo;

public class PersonalProfile : IUserRecord

{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public int Id { get; set; } = 1;
    public decimal HeightCm
    {
        get; set;
    }
}

