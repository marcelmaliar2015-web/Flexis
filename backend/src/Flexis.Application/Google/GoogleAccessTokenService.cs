using Flexis.Application.Common;
using Flexis.Domain.Google;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.Google;

public sealed record GoogleSheetAccess(string AccessToken, string OwnerEmail);

public sealed record GoogleSheetsFallbackToken(Guid? ClientCredentialId, string AccessToken);

public sealed class GoogleAccessTokenService
{
    // Google access tokens live about an hour. Refreshing well before expiry means a long run (a jobright
    // fetch, a pipeline update, resume generation) does not start with a token that dies part-way through.
    private static readonly TimeSpan RefreshSkew = TimeSpan.FromMinutes(15);

    private readonly IGoogleConnectionRepository _connections;
    private readonly IGoogleFallbackGrantRepository _grants;
    private readonly IGoogleClientCredentialStore _clients;
    private readonly IGoogleTokenProtector _protector;
    private readonly IGoogleOAuthGateway _oauth;
    private readonly GoogleAccessTokenRegistry _registry;
    private readonly GoogleClientCooldown _cooldown;
    private readonly ILogger<GoogleAccessTokenService> _logger;

    public GoogleAccessTokenService(
        IGoogleConnectionRepository connections,
        IGoogleFallbackGrantRepository grants,
        IGoogleClientCredentialStore clients,
        IGoogleTokenProtector protector,
        IGoogleOAuthGateway oauth,
        GoogleAccessTokenRegistry registry,
        GoogleClientCooldown cooldown,
        ILogger<GoogleAccessTokenService> logger)
    {
        _connections = connections;
        _grants = grants;
        _clients = clients;
        _protector = protector;
        _oauth = oauth;
        _registry = registry;
        _cooldown = cooldown;
        _logger = logger;
    }

    public async Task<string> GetAccessTokenAsync(Guid userId, CancellationToken cancellationToken)
    {
        var access = await GetSheetAccessAsync(userId, cancellationToken);
        return access.AccessToken;
    }

    /// <summary>
    /// Always the main client's token: Drive files are only visible to the client that created them.
    /// Sheets requests switch to fallback clients in the HTTP layer when the main client hits its quota.
    /// </summary>
    public async Task<GoogleSheetAccess> GetSheetAccessAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await RequireConnectionAsync(userId, cancellationToken);
        var accessToken = await GetMainAccessTokenAsync(connection, forceRefresh: false, cancellationToken);
        return new GoogleSheetAccess(accessToken, connection.GoogleEmail);
    }

    public async Task<GoogleSheetAccess> ForceRefreshSheetAccessAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var connection = await RequireConnectionAsync(userId, cancellationToken);
        var accessToken = await GetMainAccessTokenAsync(connection, forceRefresh: true, cancellationToken);
        return new GoogleSheetAccess(accessToken, connection.GoogleEmail);
    }

    /// <summary>
    /// Next token for the same Google account from a client that is neither excluded nor cooling down,
    /// main client first, then fallback clients by priority. Null when none is usable.
    /// </summary>
    public async Task<GoogleSheetsFallbackToken?> GetSheetsFallbackTokenAsync(
        Guid googleConnectionId,
        IReadOnlySet<Guid?> excludedClientIds,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByIdAsync(googleConnectionId, cancellationToken);
        if (connection is null)
        {
            return null;
        }

        var mainClientId = connection.GoogleClientCredentialId;
        if (!excludedClientIds.Contains(mainClientId) && !_cooldown.IsCooling(mainClientId))
        {
            try
            {
                var accessToken = await GetMainAccessTokenAsync(connection, forceRefresh: false, cancellationToken);
                return new GoogleSheetsFallbackToken(mainClientId, accessToken);
            }
            catch (Exception exception) when (exception is GoogleOAuthException or ValidationFailedException)
            {
                _logger.LogWarning(
                    "Main Google client for connection {ConnectionId} could not issue a token: {Message}",
                    connection.Id,
                    exception.Message);
            }
        }

        var grants = await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken);
        if (grants.Count == 0)
        {
            return null;
        }

        var clients = await _clients.ListAsync(connection.UserId, cancellationToken);
        foreach (var client in clients)
        {
            var grant = grants.FirstOrDefault(item => item.GoogleClientCredentialId == client.Id);
            if (grant is null
                || client.Id == mainClientId
                || excludedClientIds.Contains(client.Id)
                || _cooldown.IsCooling(client.Id))
            {
                continue;
            }

            try
            {
                var accessToken = await GetGrantAccessTokenAsync(connection.Id, grant, client, cancellationToken);
                return new GoogleSheetsFallbackToken(client.Id, accessToken);
            }
            catch (GoogleOAuthException exception)
            {
                _logger.LogWarning(
                    "Fallback Google client {ClientLabel} could not issue a token for connection {ConnectionId}: {Message}",
                    client.Label,
                    connection.Id,
                    exception.Message);
            }
        }

        return null;
    }

    /// <summary>
    /// Issues a brand-new token for the same connection and Google client that issued <paramref name="owner"/>'s
    /// token. Used when Google answers 401 because the token expired while a long run was using it.
    /// Returns null when no new token can be issued.
    /// </summary>
    public async Task<string?> RefreshForOwnerAsync(GoogleAccessTokenOwner owner, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByIdAsync(owner.GoogleConnectionId, cancellationToken);
        if (connection is null)
        {
            return null;
        }

        try
        {
            if (owner.ClientCredentialId == connection.GoogleClientCredentialId)
            {
                return await GetMainAccessTokenAsync(connection, forceRefresh: true, cancellationToken);
            }

            var grants = await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken);
            var grant = grants.FirstOrDefault(item => item.GoogleClientCredentialId == owner.ClientCredentialId);
            var clients = await _clients.ListAsync(connection.UserId, cancellationToken);
            var client = clients.FirstOrDefault(item => item.Id == owner.ClientCredentialId);
            if (grant is null || client is null)
            {
                return null;
            }

            return await GetGrantAccessTokenAsync(connection.Id, grant, client, cancellationToken, forceRefresh: true);
        }
        catch (Exception exception) when (exception is GoogleOAuthException or ValidationFailedException)
        {
            _logger.LogWarning(
                "Could not refresh the Google token for connection {ConnectionId} after a 401: {Message}",
                connection.Id,
                exception.Message);
            return null;
        }
    }

    private async Task<GoogleConnection> RequireConnectionAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _connections.GetByUserIdAsync(userId, cancellationToken)
            ?? throw new ValidationFailedException("Connect Gmail first.");
    }

    private async Task<string> GetMainAccessTokenAsync(
        GoogleConnection connection,
        bool forceRefresh,
        CancellationToken cancellationToken)
    {
        var owner = new GoogleAccessTokenOwner(connection.Id, connection.GoogleClientCredentialId);
        if (!forceRefresh && connection.AccessTokenExpiresAt > DateTimeOffset.UtcNow.Add(RefreshSkew))
        {
            var cached = _protector.Unprotect(connection.AccessTokenProtected);
            _registry.Register(cached, owner, connection.AccessTokenExpiresAt);
            return cached;
        }

        var client = await _clients.GetForConnectionAsync(connection.UserId, connection.GoogleClientCredentialId, cancellationToken)
            ?? throw new ValidationFailedException(
                "The Google Cloud client this Gmail connection used was removed. Reconnect Gmail on Settings.");
        var refreshToken = _protector.Unprotect(connection.RefreshTokenProtected);
        var tokens = await _oauth.RefreshAsync(refreshToken, client, cancellationToken);
        connection.ReplaceAccessToken(_protector.Protect(tokens.AccessToken), tokens.AccessTokenExpiresAt);
        await _connections.SaveChangesAsync(cancellationToken);
        _registry.Register(tokens.AccessToken, owner, tokens.AccessTokenExpiresAt);
        return tokens.AccessToken;
    }

    private async Task<string> GetGrantAccessTokenAsync(
        Guid connectionId,
        GoogleFallbackGrant grant,
        GoogleClientPair client,
        CancellationToken cancellationToken,
        bool forceRefresh = false)
    {
        var owner = new GoogleAccessTokenOwner(connectionId, client.Id);
        if (!forceRefresh && grant.AccessTokenExpiresAt > DateTimeOffset.UtcNow.Add(RefreshSkew))
        {
            var cached = _protector.Unprotect(grant.AccessTokenProtected);
            _registry.Register(cached, owner, grant.AccessTokenExpiresAt);
            return cached;
        }

        var refreshToken = _protector.Unprotect(grant.RefreshTokenProtected);
        var tokens = await _oauth.RefreshAsync(refreshToken, client, cancellationToken);
        grant.ReplaceAccessToken(_protector.Protect(tokens.AccessToken), tokens.AccessTokenExpiresAt);
        await _grants.SaveChangesAsync(cancellationToken);
        _registry.Register(tokens.AccessToken, owner, tokens.AccessTokenExpiresAt);
        return tokens.AccessToken;
    }
}
