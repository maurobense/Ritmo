namespace Ritmo.Api.Common;

internal static class HttpResultMapping
{
    public static int ToHttpStatusCode(this FailureKind kind)
    {
        return kind switch
        {
            FailureKind.Validation => 400,
            FailureKind.Unauthenticated => 401,
            FailureKind.Forbidden => 403,
            FailureKind.NotFound => 404,
            FailureKind.Conflict => 409,
            FailureKind.PayloadTooLarge => 413,
            _ => 500
        };
    }
    public static IResult ToHttpResult(this UseCaseResult result)
    {
        return result.Error is { } failure
        ? Results.Problem(failure.Detail, statusCode: failure.Kind.ToHttpStatusCode())
        : result.Value is null ? Results.NoContent() : Results.Ok(result.Value);
    }
    public static async Task<IResult> ToHttpResultAsync(this Task<UseCaseResult> result) => (await result).ToHttpResult();
}

