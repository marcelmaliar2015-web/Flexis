using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.Microsoft;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public sealed class MailAccessTokenService
{
    private static readonly TimeSpan RefreshSkew = TimeSpan.FromSeconds(60);

    private readonly IMailConnectionRepository _connections;
    private readonly IGoogleTokenProtector _protector;
    private readonly IGoogleOAuthGateway _googleOAuth;
    private readonly IGoogleClientCredentialStore _googleClients;
    private readonly IMicrosoftOAuthGateway _microsoftOAuth;

    public MailAccessTokenService(
        IMailConnectionRepository connections,
        IGoogleTokenProtector protector,
        IGoogleOAuthGateway googleOAuth,
        IGoogleClientCredentialStore googleClients,
        IMicrosoftOAuthGateway microsoftOAuth)
    {
        _connections = connections;
        _protector = protector;
        _googleOAuth = googleOAuth;
        _googleClients = googleClients;
        _microsoftOAuth = microsoftOAuth;
    }

    public async Task<(MailProvider Provider, string AccessToken)> GetAccessAsync(
        Guid userId,
        Guid connectionId,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByIdForUserAsync(userId, connectionId, cancellationToken)
            ?? throw new ValidationFailedException("Connect a mailbox on Mail Check Settings first.");

        if (connection.AccessTokenExpiresAt > DateTimeOffset.UtcNow.Add(RefreshSkew))
        {
            return (connection.Provider, _protector.Unprotect(connection.AccessTokenProtected));
        }

        var refreshToken = _protector.Unprotect(connection.RefreshTokenProtected);
        var tokens = connection.Provider switch
        {
            MailProvider.Gmail => await RefreshGoogleAsync(connection, refreshToken, cancellationToken),
            MailProvider.Outlook => await RefreshMicrosoftAsync(connection.UserId, refreshToken, cancellationToken),
            _ => throw new ValidationFailedException("Mail Check is connected to a mailbox this build cannot use yet."),
        };
        connection.ReplaceAccessToken(_protector.Protect(tokens.AccessToken), tokens.AccessTokenExpiresAt);
        await _connections.SaveChangesAsync(cancellationToken);
        return (connection.Provider, tokens.AccessToken);
    }

    private async Task<(string AccessToken, DateTimeOffset AccessTokenExpiresAt)> RefreshGoogleAsync(
        MailConnection connection,
        string refreshToken,
        CancellationToken cancellationToken)
    {
        var client = await _googleClients.GetForConnectionAsync(connection.UserId, connection.GoogleClientCredentialId, cancellationToken)
            ?? throw new ValidationFailedException(
                $"The Google Cloud client mailbox {connection.Email} used was removed. Reconnect it on Mail Check Settings.");
        var tokens = await _googleOAuth.RefreshAsync(refreshToken, client, cancellationToken);
        return (tokens.AccessToken, tokens.AccessTokenExpiresAt);
    }

    private async Task<(string AccessToken, DateTimeOffset AccessTokenExpiresAt)> RefreshMicrosoftAsync(
        Guid groupId,
        string refreshToken,
        CancellationToken cancellationToken)
    {
        var tokens = await _microsoftOAuth.RefreshAsync(groupId, refreshToken, cancellationToken);
        return (tokens.AccessToken, tokens.AccessTokenExpiresAt);
    }
}
