namespace Flexis.Application.Google;

public interface IGoogleOAuthGateway
{
    /// <summary>Whether the group (or Flexis, its fallback) has a Google Cloud client.</summary>
    Task<bool> IsConfiguredAsync(Guid groupId, CancellationToken cancellationToken);

    string CreateAuthorizationUrl(
        string state,
        string codeChallenge,
        string scopes,
        GoogleClientPair client);

    Task<GoogleOAuthTokenSet> ExchangeCodeAsync(
        string code,
        string codeVerifier,
        GoogleClientPair client,
        CancellationToken cancellationToken);

    Task<GoogleOAuthTokenSet> RefreshAsync(
        string refreshToken,
        GoogleClientPair client,
        CancellationToken cancellationToken);

    Task<GoogleUserInfo> GetUserInfoAsync(string accessToken, CancellationToken cancellationToken);

    Task RevokeAsync(string refreshToken, CancellationToken cancellationToken);
}
