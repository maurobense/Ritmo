using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectLoadInput(
    Guid? RoutineId = null,
    Guid? RoutineExerciseId = null,
    string? PlanName = null,
    string? RoutineName = null,
    string? ExerciseName = null,
    decimal? LoadKg = null,
    decimal? LoadPlates = null,
    string? LoadNote = null,
    string? Effort = null);

