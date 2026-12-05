using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;



namespace Ritmo.Application.Connect.Contracts;

public sealed record ConnectRoutineInput(
    string? Name,
    List<ConnectRoutineDay>? Days,
    string? Objective = null,
    Guid? Id = null);

