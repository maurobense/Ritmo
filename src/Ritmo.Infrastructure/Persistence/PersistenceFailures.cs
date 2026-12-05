using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence;

public enum PersistenceFailure
{
    None, Conflict, Unavailable
}

public static class PersistenceFailures
{
    public static PersistenceFailure Classify(Exception? error)
    {
        var sql = error as SqlException ?? error?.InnerException as SqlException;
        if (error is DbUpdateConcurrencyException || sql?.Number is 547 or 1205 or 2601 or 2627 or 51001)
            return PersistenceFailure.Conflict;
        return sql is not null ? PersistenceFailure.Unavailable : PersistenceFailure.None;
    }
}

