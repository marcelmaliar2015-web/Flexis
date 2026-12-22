namespace Flexis.Application.Microsoft;

public interface IMicrosoftOAuthGateway
{
    /// <summary>Whether the group (or Flexis, its fallback) has a Microsoft client (ADR 061).</summary>
    Task<bool> IsConfiguredAsync(Guid groupId, CancellationToken cancellationToken);

    Task<string> CreateAuthorizationUrlAsync(
        Guid groupId,
        string state,
        string codeChallenge,
        string scopes,
        CancellationToken cancellationToken);

    Task<MicrosoftOAuthTokenSet> ExchangeCodeAsync(
        Guid groupId,
        string code,
        string codeVerifier,
        CancellationToken cancellationToken);

    Task<MicrosoftOAuthTokenSet> RefreshAsync(Guid groupId, string refreshToken, CancellationToken cancellationToken);

    Task<MicrosoftUserInfo> GetUserInfoAsync(string accessToken, CancellationToken cancellationToken);
}
