using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectRoutineDay(
    string? Name,
    List<ConnectRoutineExercise>? Exercises,
    int? Weekday = null,
    Guid? Id = null);

