using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectTrainingInput(
    string Name,
    decimal Minutes,
    decimal WeightKg,
    List<ExerciseInput> Exercises,
    string? Effort = null,
    Guid? RoutineId = null,
    string? PlanName = null,
    string? RoutineName = null,
    DateOnly Day = default);

