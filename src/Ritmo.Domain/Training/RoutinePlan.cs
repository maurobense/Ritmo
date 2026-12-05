using System.Text.Json.Serialization;
namespace Ritmo;

public class RoutinePlan : IUserRecord

{

    [JsonIgnore]
    public Guid UserId
    {
        get; set;
    }
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Name
    {
        get; set;
    }
    public string? Objective
    {
        get; set;
    }
    public bool IsActive
    {
        get; set;
    }
    public List<Routine> Days { get; set; } = [];
}

