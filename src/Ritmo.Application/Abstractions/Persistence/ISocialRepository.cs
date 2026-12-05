namespace Ritmo.Application.Abstractions.Persistence;

public interface ISocialRepository
{
    Task<List<RecipeShare>> ListReceivedRecipesAsync(CancellationToken ct, Guid user);
    Task<List<RecipeCopyReference>> ListSavedRecipeReferencesAsync(CancellationToken ct);
    Task<List<Friendship>> ListFriendshipsAsync(CancellationToken ct, Guid user);
    Task<Dictionary<Guid, AccountName>> GetFriendNamesAsync(CancellationToken ct, Guid[] ids);
    Task<int> CountUnseenRecipesAsync(CancellationToken ct);
    Task<List<SharedRecipeActivity>> ListShareActivityAsync(CancellationToken ct);
    Task<Dictionary<Guid, AccountName>> GetSenderNamesAsync(CancellationToken ct, Guid[] senderIds);
    Task<int> MarkReceivedRecipesSeenAsync(SeenInput input, CancellationToken ct);
    Task<AccountName?> FindPeerByUsernameAsync(CancellationToken ct, string name);
    Task<Friendship?> FindFriendshipPairAsync(
        CancellationToken ct,
        Guid first,
        Guid second);
    Task<Friendship?> FindIncomingRequestAsync(Guid id, CancellationToken ct);
    Task<Friendship?> FindOwnedFriendshipAsync(Guid id, CancellationToken ct);
    Task<bool> IsFriendAsync(
        ShareInput input,
        CancellationToken ct,
        Guid user);
    Task<Recipe?> GetOwnRecipeForSharingAsync(Guid id, CancellationToken ct);
    Task<string> GetAuthorNameAsync(CancellationToken ct, Guid user);
    Task<RecipeShare?> FindIdenticalShareAsync(
        Guid id,
        ShareInput input,
        CancellationToken ct,
        Guid user,
        string hash);
    Task<List<Recipe>> SearchPublicRecipesAsync(
        int? page,
        CancellationToken ct,
        string term);
    Task<Dictionary<Guid, AccountName>> GetAuthorNamesAsync(CancellationToken ct, Guid[] authorIds);
    Task<Recipe?> GetPublicRecipeAsync(Guid id, CancellationToken ct);
    Task<string> GetRecipeAuthorNameAsync(CancellationToken ct, Recipe recipe);
    Task<RecipeShare?> FindReceivedShareAsync(Guid id, CancellationToken ct);
    Task<Recipe?> FindExistingCopyAsync(
        RecipeSnapshot snapshot,
        CancellationToken ct,
        string hash);
    Task<List<Food>> ListOwnIngredientFoodsAsync(CancellationToken ct);
}

