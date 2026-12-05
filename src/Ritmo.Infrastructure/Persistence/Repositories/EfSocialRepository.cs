using Microsoft.EntityFrameworkCore;

namespace Ritmo.Infrastructure.Persistence.Repositories;

internal sealed class EfSocialRepository(RitmoDb db) : ISocialRepository
{
    public Task<List<RecipeShare>> ListReceivedRecipesAsync(CancellationToken ct, Guid user)
    {
        return db.RecipeShares.AsNoTracking().Where(s => s.RecipientId == user)

            .OrderByDescending(s => s.CreatedAt)
            .ThenByDescending(s => s.Id)
            .Take(50)
            .ToListAsync(ct);
    }
    public Task<List<RecipeCopyReference>> ListSavedRecipeReferencesAsync(CancellationToken ct)
    {
        return db.Recipes.AsNoTracking().Where(r => r.SourceRecipeId != null)

            .Select(r => new RecipeCopyReference(r.Id, r.SourceRecipeId, r.SourceSignature))
            .ToListAsync(ct);
    }
    public Task<List<Friendship>> ListFriendshipsAsync(CancellationToken ct, Guid user)
    {
        return db.Friendships.AsNoTracking()
            .Where(f => f.RequesterId == user || f.RecipientId == user)

            .OrderByDescending(f => f.CreatedAt)
            .ToListAsync(ct);
    }
    public Task<Dictionary<Guid, AccountName>> GetFriendNamesAsync(CancellationToken ct, Guid[] ids)
    {
        return db.Accounts.Where(a => ids.Contains(a.Id))
            .Select(a => new AccountName(a.Id, a.Username))
            .ToDictionaryAsync(a => a.Id, ct);
    }
    public Task<int> CountUnseenRecipesAsync(CancellationToken ct)
    {
        return db.RecipeShares.Where(s => s.RecipientId == db.CurrentUserId).CountAsync(s => s.SeenAt == null, ct);
    }
    public Task<List<SharedRecipeActivity>> ListShareActivityAsync(CancellationToken ct)
    {
        return db.RecipeShares.AsNoTracking()
            .Where(s => s.RecipientId == db.CurrentUserId)
            .OrderByDescending(s => s.CreatedAt)
            .ThenByDescending(s => s.Id)
            .Take(50)

            .Select(s => new SharedRecipeActivity(s.Id, s.SenderId, s.CreatedAt))
            .ToListAsync(ct);
    }
    public Task<Dictionary<Guid, AccountName>> GetSenderNamesAsync(CancellationToken ct, Guid[] senderIds)
    {
        return db.Accounts.Where(a => senderIds.Contains(a.Id))
            .Select(a => new AccountName(a.Id, a.Username))
            .ToDictionaryAsync(a => a.Id, ct);
    }
    public Task<int> MarkReceivedRecipesSeenAsync(SeenInput input, CancellationToken ct)
    {
        return db.RecipeShares
            .Where(s => s.RecipientId == db.CurrentUserId && s.SeenAt == null && s.CreatedAt <= input.Through)
            .ExecuteUpdateAsync(set => set.SetProperty(s => s.SeenAt, DateTimeOffset.UtcNow), ct);
    }
    public Task<AccountName?> FindPeerByUsernameAsync(CancellationToken ct, string name)
    {
        return db.Accounts
            .Where(a => a.NormalizedUsername == name.ToUpperInvariant() && a.PasswordHash != null)

            .Select(a => new AccountName(a.Id, a.Username))
            .SingleOrDefaultAsync(ct);
    }
    public Task<Friendship?> FindFriendshipPairAsync(
        CancellationToken ct,
        Guid first,
        Guid second)
    {
        return db.Friendships
            .SingleOrDefaultAsync(f => f.PairFirstId == first && f.PairSecondId == second, ct);
    }
    public Task<Friendship?> FindIncomingRequestAsync(Guid id, CancellationToken ct)
    {
        return db.Friendships
            .SingleOrDefaultAsync(f => f.Id == id && f.RecipientId == db.CurrentUserId, ct);
    }
    public Task<Friendship?> FindOwnedFriendshipAsync(Guid id, CancellationToken ct)
    {
        return db.Friendships
            .SingleOrDefaultAsync(f => f.Id == id &&
            (f.RequesterId == db.CurrentUserId || f.RecipientId == db.CurrentUserId), ct);
    }
    public Task<bool> IsFriendAsync(
        ShareInput input,
        CancellationToken ct,
        Guid user)
    {
        return db.Friendships.AnyAsync(f => f.AcceptedAt != null
                &&
            (f.RequesterId == user && f.RecipientId == input.FriendId
                || f.RecipientId == user && f.RequesterId == input.FriendId), ct);
    }
    public Task<Recipe?> GetOwnRecipeForSharingAsync(Guid id, CancellationToken ct)
    {
        return db.Recipes.AsNoTracking().Include(r => r.Ingredients)
            .ThenInclude(i => i.Food)

            .AsSplitQuery()
            .SingleOrDefaultAsync(r => r.Id == id, ct);
    }
    public Task<string> GetAuthorNameAsync(CancellationToken ct, Guid user)
    {
        return db.Accounts.Where(a => a.Id == user).Select(a => a.Username).SingleAsync(ct);
    }
    public Task<RecipeShare?> FindIdenticalShareAsync(
        Guid id,
        ShareInput input,
        CancellationToken ct,
        Guid user,
        string hash)
    {
        return db.RecipeShares
            .SingleOrDefaultAsync(s => s.SenderId == user && s.RecipientId == input.FriendId &&
            s.SourceRecipeId == id
                && s.SourceSignature == hash, ct);
    }
    public Task<List<Recipe>> SearchPublicRecipesAsync(
        int? page,
        CancellationToken ct,
        string term)
    {
        return db.Recipes.IgnoreQueryFilters().AsNoTracking()
            .Where(r => r.IsPublic &&
              r.UserId != db.CurrentUserId && (term == "" || EF.Functions.Collate(r.Name, "Latin1_General_100_CI_AI").Contains(term)))
            .OrderBy(r => r.Name)
            .ThenBy(r => r.Id)

            .Skip((page ?? 0) * 20)
            .Take(21)
            .Include(r => r.Ingredients)
            .ThenInclude(i => i.Food)
            .AsSplitQuery()
            .ToListAsync(ct);
    }
    public Task<Dictionary<Guid, AccountName>> GetAuthorNamesAsync(CancellationToken ct, Guid[] authorIds)
    {
        return db.Accounts.Where(a => authorIds.Contains(a.Id))
            .Select(a => new AccountName(a.Id, a.Username))
            .ToDictionaryAsync(a => a.Id, ct);
    }
    public Task<Recipe?> GetPublicRecipeAsync(Guid id, CancellationToken ct)
    {
        return db.Recipes.IgnoreQueryFilters().AsNoTracking()
            .Include(r => r.Ingredients)
            .ThenInclude(i => i.Food)
            .AsSplitQuery()

            .SingleOrDefaultAsync(r => r.Id == id && r.IsPublic, ct);
    }
    public Task<string> GetRecipeAuthorNameAsync(CancellationToken ct, Recipe recipe)
    {
        return db.Accounts.Where(a => a.Id == recipe.UserId)
            .Select(a => a.Username).SingleAsync(ct);
    }
    public Task<RecipeShare?> FindReceivedShareAsync(Guid id, CancellationToken ct)
    {
        return db.RecipeShares.AsNoTracking()
            .SingleOrDefaultAsync(s => s.Id == id && s.RecipientId == db.CurrentUserId, ct);
    }
    public Task<Recipe?> FindExistingCopyAsync(
        RecipeSnapshot snapshot,
        CancellationToken ct,
        string hash)
    {
        return db.Recipes
            .SingleOrDefaultAsync(r => r.Id == snapshot.SourceRecipeId
                ||
            r.SourceRecipeId == snapshot.SourceRecipeId && r.SourceSignature == hash, ct);
    }
    public Task<List<Food>> ListOwnIngredientFoodsAsync(CancellationToken ct)
    {
        return db.Foods.Where(f => f.UserId == db.CurrentUserId).ToListAsync(ct);
    }
}

