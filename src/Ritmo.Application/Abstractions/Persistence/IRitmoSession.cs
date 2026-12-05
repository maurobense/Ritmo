using System.Data;

namespace Ritmo.Application.Abstractions.Persistence;

/// <summary>One account-scoped unit of work shared by the repositories in a request.</summary>
public interface IRitmoSession
{
    Guid CurrentUserId
    {
        get; set;
    }
    IReportingRepository Reporting
    {
        get;
    }
    IWellnessRepository Wellness
    {
        get;
    }
    INutritionRepository Nutrition
    {
        get;
    }
    ITrainingRepository Training
    {
        get;
    }
    IGoalsRepository Goals
    {
        get;
    }
    IConnectRepository Connect
    {
        get;
    }
    IAccountsRepository Accounts
    {
        get;
    }
    ISocialRepository Social
    {
        get;
    }
    IConnectReadRepository ConnectRead
    {
        get;
    }
    IFoodCatalogRepository FoodCatalog
    {
        get;
    }
    IMealRecipesRepository MealRecipes
    {
        get;
    }
    IOfflineRepository Offline
    {
        get;
    }

    void Add<T>(T entity) where T : class;
    void AddRange<T>(IEnumerable<T> entities) where T : class;
    void Remove<T>(T entity) where T : class;
    void Attach<T>(T entity) where T : class;
    void ClearTracking();
    IReadOnlyCollection<T> Tracked<T>() where T : class;
    Task AcquireAccountLockAsync(CancellationToken cancellationToken);
    Task<int> SaveChangesAsync(CancellationToken cancellationToken);
    Task<int> DeleteRecordAsync<T>(
        Guid id,
        CancellationToken cancellationToken,
        bool cardioOnly = false) where T : class;
    Task<IApplicationTransaction> BeginTransactionAsync(IsolationLevel isolationLevel, CancellationToken cancellationToken);
}

public interface IApplicationTransaction : IAsyncDisposable
{
    Task CommitAsync(CancellationToken cancellationToken = default);
    Task RollbackAsync(CancellationToken cancellationToken = default);
}

