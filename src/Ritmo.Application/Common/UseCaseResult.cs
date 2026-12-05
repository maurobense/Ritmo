namespace Ritmo.Application.Common;

public enum FailureKind
{
    Validation, Unauthenticated, Forbidden, NotFound, Conflict, PayloadTooLarge
}
public sealed record ApplicationFailure(FailureKind Kind, string Detail);
public sealed record UseCaseResult(object? Value = null, ApplicationFailure? Error = null)
{
    public bool IsSuccess => Error is null;
    public static UseCaseResult Ok(object? value) => new(value);
    public static UseCaseResult NoContent() => new();
    public static UseCaseResult Failure(FailureKind kind, string detail) => new(Error: new(kind, detail));
}

