using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectRoutineExercise(
    string? Name,
    int? Sets = null,
    int? Reps = null,
    int? RepsMax = null,
    Guid? Id = null,
    List<ConnectLoadPoint>? History = null,
    string? Notes = null,
    string? LoadNote = null,
    string? Measurement = null,
    int? DurationSeconds = null,
    int? RestSeconds = null,
    decimal? DistanceMeters = null,
    string? SupersetGroup = null);

