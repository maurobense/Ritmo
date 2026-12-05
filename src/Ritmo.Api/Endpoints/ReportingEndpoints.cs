namespace Ritmo.Api.Endpoints;

internal static class ReportingEndpoints
{
    public static void MapReporting(this RouteGroupBuilder api)
    {
        api.MapGet(
            "/day/{day}",
            (DateOnly day, ReportingQueries useCase, CancellationToken ct) => useCase.GetDay(day, ct).ToHttpResultAsync());
        api.MapGet(
            "/balance-history/{through}",
            (DateOnly through, int? days, ReportingQueries useCase, CancellationToken ct) => useCase.GetBalanceHistory(through, days, ct).ToHttpResultAsync());
        api.MapGet("/catalog", (ReportingQueries useCase, CancellationToken ct) => useCase.GetCatalog(ct).ToHttpResultAsync());
        api.MapGet("/progress", (ReportingQueries useCase, CancellationToken ct) => useCase.GetProgress(ct).ToHttpResultAsync());
    }
}

