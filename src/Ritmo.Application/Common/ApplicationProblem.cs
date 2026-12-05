using System.Data;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;



namespace Ritmo.Application.Common;

public sealed class ApplicationProblem(string message, FailureKind kind = FailureKind.Validation) : Exception(message)
{
    public FailureKind Kind { get; } = kind;
}

