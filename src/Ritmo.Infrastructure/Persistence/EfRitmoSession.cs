using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace Ritmo.Infrastructure.Persistence;

internal sealed class EfRitmoSession(
    RitmoDb db,
    IReportingRepository reporting,
    IWellnessRepository wellness,
    INutritionRepository nutrition,
    ITrainingRepository training,
    IGoalsRepository goals,
    IConnectRepository connect,
    IAccountsRepository accounts,
    ISocialRepository social,
    IConnectReadRepository connectRead,
    IFoodCatalogRepository foodCatalog,
    IMealRecipesRepository mealRecipes,
    IOfflineRepository offline) : IRitmoSession
{
    public Guid CurrentUserId
    {
        get => db.CurrentUserId; set => db.CurrentUserId = value;
    }
    public IReportingRepository Reporting => reporting;
    public IWellnessRepository Wellness => wellness;
    public INutritionRepository Nutrition => nutrition;
    public ITrainingRepository Training => training;
    public IGoalsRepository Goals => goals;
    public IConnectRepository Connect => connect;
    public IAccountsRepository Accounts => accounts;
    public ISocialRepository Social => social;
    public IConnectReadRepository ConnectRead => connectRead;
    public IFoodCatalogRepository FoodCatalog => foodCatalog;
    public IMealRecipesRepository MealRecipes => mealRecipes;
    public IOfflineRepository Offline => offline;

    public void Add<T>(T entity) where T : class => db.Set<T>().Add(entity);
    public void AddRange<T>(IEnumerable<T> entities) where T : class => db.Set<T>().AddRange(entities);
    public void Remove<T>(T entity) where T : class => db.Set<T>().Remove(entity);
    public void Attach<T>(T entity) where T : class => db.Set<T>().Attach(entity);
    public IReadOnlyCollection<T> Tracked<T>() where T : class => db.Set<T>().Local.ToArray();
    public void ClearTracking() => db.ChangeTracker.Clear();
    public Task AcquireAccountLockAsync(CancellationToken cancellationToken) => connect.AcquireAccountLockAsync(cancellationToken);
    public Task<int> SaveChangesAsync(CancellationToken cancellationToken) => db.SaveChangesAsync(cancellationToken);

    public Task<int> DeleteRecordAsync<T>(
        Guid id,
        CancellationToken cancellationToken,
        bool cardioOnly = false) where T : class
    {
        if (cardioOnly)
        {
            if (typeof(T) != typeof(Workout))
                throw new ArgumentException("Cardio deletion requires a workout.");
            return db.Workouts.Where(w => w.Id == id && w.CardioActivity != null).ExecuteDeleteAsync(cancellationToken);
        }

        return db.Set<T>()
            .Where(entity => EF.Property<Guid>(entity, "Id") == id).ExecuteDeleteAsync(cancellationToken);
    }

    public async Task<IApplicationTransaction> BeginTransactionAsync(IsolationLevel isolationLevel, CancellationToken cancellationToken)
    {
        return new EfApplicationTransaction(await db.Database.BeginTransactionAsync(isolationLevel, cancellationToken));
    }
    private sealed class EfApplicationTransaction(IDbContextTransaction transaction) : IApplicationTransaction
    {
        public Task CommitAsync(CancellationToken cancellationToken = default) => transaction.CommitAsync(cancellationToken);
        public Task RollbackAsync(CancellationToken cancellationToken = default) => transaction.RollbackAsync(cancellationToken);
        public ValueTask DisposeAsync() => transaction.DisposeAsync();
    }
}

