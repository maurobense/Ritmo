using System.Data;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
namespace Ritmo.Application.Social;

public sealed class SocialUseCases(IRitmoSession session)
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private static Nutrients Nutrition(RecipeSnapshot recipe)
    {
        return recipe.Ingredients.Aggregate(Nutrients.Zero,
            (sum, item) => sum + item.Nutrition.Scale(item.Quantity / item.ReferenceAmount)).Scale(1 / recipe.Servings).Rounded();
    }
    private static string Signature(RecipeSnapshot recipe)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(recipe, Json))));
    }
    private static object RecipeView(RecipeSnapshot recipe)
    {
        return new
        {
            recipe.SourceRecipeId,
            recipe.Name,
            recipe.Author,
            recipe.Servings,
            recipe.Ingredients,
            nutrition = Nutrition(recipe)
        }
        ;
    }
    private static RecipeSnapshot Snapshot(Recipe recipe, string author)
    {
        return new(recipe.Id, recipe.Name, recipe.Servings, author,
            recipe.Ingredients.OrderBy(i => i.Position)
                .Select(i => new SharedIngredient(i.Food.Name, i.Food.Unit,
                    i.Food.ReferenceAmount, i.Quantity, i.Food.Nutrition with
                    {
                    })).ToList());
    }
    public async Task<UseCaseResult> Overview(string? csrfToken, CancellationToken ct)
    {
        var user = session.CurrentUserId;
        var friendships = await Friends(ct);
        var shares = await session.Social.ListReceivedRecipesAsync(ct, user);
        var copies = await session.Social.ListSavedRecipeReferencesAsync(ct);
        return UseCaseResult.Ok(new
        {
            csrfToken = csrfToken,
            friendships,
            shares = shares
                .Select(s => new
                {
                    s.Id,
                    s.CreatedAt,
                    s.SeenAt,
                    recipe = RecipeView(JsonSerializer.Deserialize<RecipeSnapshot>(s.Snapshot, Json)!),
                    savedRecipeId = copies.FirstOrDefault(r => r.SourceRecipeId == s.SourceRecipeId && r.SourceSignature == s.SourceSignature)?.Id
                })
        });
    }

    private async Task<FriendView[]> Friends(CancellationToken ct)
    {
        var user = session.CurrentUserId;
        var relations = await session.Social.ListFriendshipsAsync(ct, user);
        var ids = relations
            .Select(f => f.RequesterId == user ? f.RecipientId : f.RequesterId).ToArray();
        var names = await session.Social.GetFriendNamesAsync(ct, ids);
        return relations
            .Select(f =>
            {
                var peer = f.RequesterId == user ? f.RecipientId : f.RequesterId;
                return new FriendView(f.Id, peer, names.GetValueOrDefault(peer)?.Username ?? "Cuenta",
                    f.AcceptedAt.HasValue ? "accepted" : f.RequesterId == user ? "outgoing" : "incoming");
            }).ToArray();
    }

    public async Task<UseCaseResult> Activity(CancellationToken ct)
    {
        var friendships = await Friends(ct);

        var unseenRecipes = await session.Social.CountUnseenRecipesAsync(ct);
        // Poll metadata only: recipe snapshots and nutrition stay in the explicit recipe view.
        var shares = await session.Social.ListShareActivityAsync(ct);
        var senderIds = shares.Select(s => s.SenderId).Distinct().ToArray();
        var names = await session.Social.GetSenderNamesAsync(ct, senderIds);
        return UseCaseResult.Ok(new
        {
            friendships,
            pendingRequests = friendships.Count(f => f.Status == "incoming"),
            unseenRecipes,
            shares = shares
                .Select(s => new { s.Id, s.CreatedAt, username = names.GetValueOrDefault(s.SenderId)?.Username ?? "Un amigo" })
        });
    }

    public async Task<UseCaseResult> MarkSeen(SeenInput input, CancellationToken ct)
    {
        if (input.Through == default || input.Through > DateTimeOffset.UtcNow.AddMinutes(1))
            throw new ApplicationProblem("Volvé a abrir las recetas recibidas.");
        await session.Social.MarkReceivedRecipesSeenAsync(input, ct);
        return UseCaseResult.NoContent();
    }

    public async Task<UseCaseResult> RequestFriend(FriendInput input, CancellationToken ct)
    {
        var name = input.Username?.Trim() ?? "";
        if (name.Length is < 3 or > 32)
            throw new ApplicationProblem("Ingresá el nombre de usuario de la otra persona.");
        var peer = await session.Social.FindPeerByUsernameAsync(ct, name);
        if (peer is null)
            throw new ApplicationProblem("No encontré una cuenta con ese nombre de usuario.", FailureKind.NotFound);
        var user = session.CurrentUserId;
        if (peer.Id == user)
            throw new ApplicationProblem("Ingresá el usuario de otra persona.");
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var first = user.CompareTo(peer.Id) < 0 ? user : peer.Id;
        var second = first == user ? peer.Id : user;
        var relation = await session.Social.FindFriendshipPairAsync(ct, first, second);
        var existed = relation is not null;
        relation ??= new Friendship { RequesterId = user, RecipientId = peer.Id, PairFirstId = first, PairSecondId = second };
        if (!existed)
            session.Add(relation);
        await session.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            relation.Id,
            peer.Username,
            alreadyExists = existed,
            status = relation.AcceptedAt.HasValue ? "accepted" : relation.RequesterId == user ? "outgoing" : "incoming"
        });
    }

    public async Task<UseCaseResult> AcceptFriend(Guid id, CancellationToken ct)
    {
        var relation = await session.Social.FindIncomingRequestAsync(id, ct)
        ?? throw new ApplicationProblem("Esa solicitud no está disponible.", FailureKind.NotFound);
        relation.AcceptedAt ??= DateTimeOffset.UtcNow;
        await session.SaveChangesAsync(ct);
        return UseCaseResult.NoContent();
    }
    public async Task<UseCaseResult> RemoveFriend(Guid id, CancellationToken ct)
    {
        var relation = await session.Social.FindOwnedFriendshipAsync(id, ct)
        ?? throw new ApplicationProblem("Ese vínculo no está disponible.", FailureKind.NotFound);
        session.Remove(relation);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.NoContent();
    }

    public async Task<UseCaseResult> ShareRecipe(
        Guid id,
        ShareInput input,
        CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var user = session.CurrentUserId;
        if (!await session.Social.IsFriendAsync(input, ct, user))
            throw new ApplicationProblem("Primero deben aceptar la solicitud de amistad.", FailureKind.Forbidden);
        var recipe = await session.Social.GetOwnRecipeForSharingAsync(id, ct) ?? throw new ApplicationProblem("Esa receta no está en tu biblioteca.", FailureKind.NotFound);
        var author = await session.Social.GetAuthorNameAsync(ct, user);
        var snapshot = Snapshot(recipe, author);
        var hash = Signature(snapshot);
        var share = await session.Social.FindIdenticalShareAsync(id, input, ct, user, hash);
        var existed = share is not null;
        share ??= new RecipeShare
        {
            SenderId = user,
            RecipientId = input.FriendId,
            SourceRecipeId = id,
            SourceSignature = hash,
            Snapshot = JsonSerializer.Serialize(snapshot, Json)
        };
        if (!existed)
            session.Add(share);
        await session.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return UseCaseResult.Ok(new
        {
            share.Id,
            alreadyShared = existed
        });
    }

    public async Task<UseCaseResult> Community(
        string? query,
        int? page,
        CancellationToken ct)
    {
        var term = (query ?? "").Trim();
        if (term.Length > 120 || page is < 0 or > 1000)
            throw new ApplicationProblem("Probá una búsqueda más corta.");
        var recipes = await session.Social.SearchPublicRecipesAsync(page, ct, term);
        var authorIds = recipes.Select(r => r.UserId).Distinct().ToArray();
        var authors = await session.Social.GetAuthorNamesAsync(ct, authorIds);
        return UseCaseResult.Ok(new
        {
            hasMore = recipes.Count > 20,
            recipes = recipes.Take(20)
                .Select(r =>
                RecipeView(Snapshot(r, authors.GetValueOrDefault(r.UserId)?.Username ?? "Cuenta")))
        });
    }
    public async Task<UseCaseResult> CopyPublic(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var recipe = await session.Social.GetPublicRecipeAsync(id, ct) ?? throw new ApplicationProblem("Esta receta ya no está publicada.", FailureKind.NotFound);
        var author = await session.Social.GetRecipeAuthorNameAsync(ct, recipe);
        var result = await Copy(Snapshot(recipe, author), ct);
        await transaction.CommitAsync(ct);
        return result;
    }
    public async Task<UseCaseResult> CopyShared(Guid id, CancellationToken ct)
    {
        await using var transaction = await session.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        await session.AcquireAccountLockAsync(ct);
        var share = await session.Social.FindReceivedShareAsync(id, ct)
        ?? throw new ApplicationProblem("Esa receta no fue compartida con tu cuenta.", FailureKind.NotFound);
        var result = await Copy(JsonSerializer.Deserialize<RecipeSnapshot>(share.Snapshot, Json)!, ct);
        await transaction.CommitAsync(ct);
        return result;
    }

    private async Task<UseCaseResult> Copy(RecipeSnapshot snapshot, CancellationToken ct)
    {
        var hash = Signature(snapshot);
        var existing = await session.Social.FindExistingCopyAsync(snapshot, ct, hash);
        if (existing is not null)
            return UseCaseResult.Ok(new
            {
                recipeId = existing.Id,
                alreadySaved = true,
                existing.Name
            });
        var foods = await session.Social.ListOwnIngredientFoodsAsync(ct);
        var copy = new Recipe
        {
            UserId = session.CurrentUserId,
            Name = snapshot.Name,
            Servings = snapshot.Servings,
            IsPublic = false,
            SourceRecipeId = snapshot.SourceRecipeId,
            SourceSignature = hash,
            SourceAuthor = snapshot.Author
        };
        foreach (var ingredient in snapshot.Ingredients)
        {
            var food = foods.FirstOrDefault(f => string.Equals(f.Name, ingredient.Name, StringComparison.OrdinalIgnoreCase)
                    &&
                f.Unit == ingredient.Unit
                    && f.ReferenceAmount == ingredient.ReferenceAmount
                    && f.Nutrition == ingredient.Nutrition);
            if (food is null)
            {
                food = new Food
                {
                    UserId = session.CurrentUserId,
                    Name = ingredient.Name,
                    Unit = ingredient.Unit,
                    ReferenceAmount = ingredient.ReferenceAmount,
                    Nutrition = ingredient.Nutrition with { }
                };
                session.Add(food);
                foods.Add(food);
            }
            copy.Ingredients.Add(new Ingredient { FoodId = food.Id, Food = food, Quantity = ingredient.Quantity, Position = copy.Ingredients.Count });
        }
        session.Add(copy);
        await session.SaveChangesAsync(ct);
        return UseCaseResult.Ok(new
        {
            recipeId = copy.Id,
            alreadySaved = false,
            copy.Name
        });
    }

}

