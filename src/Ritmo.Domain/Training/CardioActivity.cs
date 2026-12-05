using System.Text.Json.Serialization;
namespace Ritmo;

public record CardioActivity(
    string Name,
    int StepsPerMinute,
    IReadOnlyDictionary<string, decimal> Met);

