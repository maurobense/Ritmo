namespace Ritmo.Application.Social.Contracts;

public sealed record FriendView(
    Guid Id,
    Guid UserId,
    string Username,
    string Status);

