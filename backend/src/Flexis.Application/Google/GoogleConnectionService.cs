using System.Security.Cryptography;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Flexis.Application.MailCheck;
using Flexis.Domain.Google;

namespace Flexis.Application.Google;

public sealed class GoogleConnectionService
{
    private static readonly TimeSpan OAuthStateLifetime = TimeSpan.FromMinutes(10);
    private static readonly Uri SettingsPath = new("/settings", UriKind.Relative);
    private static readonly Uri JobApplicationPath = new("/job-application", UriKind.Relative);

    private readonly IGoogleOAuthGateway _oauth;
    private readonly IGoogleOAuthStateStore _states;
    private readonly IGoogleTokenProtector _protector;
    private readonly IGoogleConnectionRepository _connections;
    private readonly IGoogleFallbackGrantRepository _grants;
    private readonly IGoogleClientCredentialStore _clients;
    private readonly GoogleClientCooldown _cooldown;
    private readonly IFrontendOrigins _frontendOrigins;
    private readonly GoogleDriveLayoutService _driveLayout;
    private readonly JobApplicationActivity _activity;
    private readonly MailConnectionService _mailConnections;

    public GoogleConnectionService(
        IGoogleOAuthGateway oauth,
        IGoogleOAuthStateStore states,
        IGoogleTokenProtector protector,
        IGoogleConnectionRepository connections,
        IGoogleFallbackGrantRepository grants,
        IGoogleClientCredentialStore clients,
        GoogleClientCooldown cooldown,
        IFrontendOrigins frontendOrigins,
        GoogleDriveLayoutService driveLayout,
        JobApplicationActivity activity,
        MailConnectionService mailConnections)
    {
        _oauth = oauth;
        _states = states;
        _protector = protector;
        _connections = connections;
        _grants = grants;
        _clients = clients;
        _cooldown = cooldown;
        _frontendOrigins = frontendOrigins;
        _driveLayout = driveLayout;
        _activity = activity;
        _mailConnections = mailConnections;
    }

    public async Task<GoogleConnectionStatusDto> GetStatusAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByUserIdAsync(userId, cancellationToken);
        return new GoogleConnectionStatusDto(
            await _oauth.IsConfiguredAsync(userId, cancellationToken),
            connection is not null,
            connection?.GoogleEmail,
            connection?.ConnectedAt,
            GoogleWorkspaceScopes.Capabilities,
            connection is null ? [] : await ListFallbackClientsAsync(connection, cancellationToken));
    }

    public async Task<GoogleConnectStartDto> StartConnectAsync(
        Guid userId,
        GoogleConnectStartRequest request,
        CancellationToken cancellationToken)
    {
        var client = await _clients.GetPrimaryAsync(userId, cancellationToken)
            ?? throw new ValidationFailedException("An admin must save the Google Cloud client in Settings.");
        return StartAuthorization(
            userId,
            request.ReturnUrl,
            OAuthConnectTarget.JobApplication,
            GoogleWorkspaceScopes.Request,
            client);
    }

    public async Task<GoogleConnectStartDto> StartFallbackLinkAsync(
        Guid userId,
        Guid clientCredentialId,
        GoogleConnectStartRequest request,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByUserIdAsync(userId, cancellationToken)
            ?? throw new ValidationFailedException("Connect Gmail first.");
        if (connection.GoogleClientCredentialId == clientCredentialId)
        {
            throw new ValidationFailedException("This is already the main client for your Gmail connection.");
        }

        var client = await _clients.GetForConnectionAsync(userId, clientCredentialId, cancellationToken)
            ?? throw new NotFoundException("Google Cloud client was not found.");
        return StartAuthorization(
            userId,
            request.ReturnUrl,
            OAuthConnectTarget.JobApplicationFallback,
            GoogleWorkspaceScopes.SheetsFallbackRequest,
            client);
    }

    public async Task UnlinkFallbackAsync(
        Guid userId,
        Guid clientCredentialId,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByUserIdAsync(userId, cancellationToken);
        if (connection is null)
        {
            return;
        }

        var grants = await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken);
        var grant = grants.FirstOrDefault(item => item.GoogleClientCredentialId == clientCredentialId);
        if (grant is null)
        {
            return;
        }

        await _oauth.RevokeAsync(_protector.Unprotect(grant.RefreshTokenProtected), cancellationToken);
        _grants.Remove(grant);
        await _grants.SaveChangesAsync(cancellationToken);
    }

    public async Task<string> CompleteCallbackAsync(
        string? code,
        string? state,
        string? error,
        CancellationToken cancellationToken)
    {
        var fallback = FallbackReturnUrl();
        if (string.IsNullOrWhiteSpace(state) || !_states.TryTake(state, out var pending) || pending is null)
        {
            return AppendResult(fallback, "error");
        }

        if (!string.IsNullOrWhiteSpace(error))
        {
            var result = string.Equals(error, "access_denied", StringComparison.Ordinal) ? "denied" : "error";
            return RedirectResult(pending, result);
        }

        if (string.IsNullOrWhiteSpace(code))
        {
            return RedirectResult(pending, "error");
        }

        var client = await _clients.GetForConnectionAsync(pending.UserId, pending.ClientCredentialId, cancellationToken);
        if (client is null)
        {
            return RedirectResult(pending, "error");
        }

        try
        {
            var tokens = await _oauth.ExchangeCodeAsync(code, pending.CodeVerifier, client, cancellationToken);
            var profile = await _oauth.GetUserInfoAsync(tokens.AccessToken, cancellationToken);
            if (pending.Target == OAuthConnectTarget.MailCheck)
            {
                await _mailConnections.CompleteGmailConnectAsync(
                    pending.UserId,
                    tokens,
                    profile,
                    client.Id,
                    cancellationToken);
                return MailConnectionService.AppendMailboxResult(pending.ReturnUrl, "connected");
            }

            if (pending.Target == OAuthConnectTarget.JobApplicationFallback)
            {
                var linkResult = await CompleteFallbackLinkAsync(pending.UserId, client, tokens, profile, cancellationToken);
                return RedirectResult(pending, linkResult);
            }

            if (string.IsNullOrWhiteSpace(tokens.RefreshToken))
            {
                throw new GoogleOAuthException("Google did not return a refresh token.");
            }

            var existing = await _connections.GetByUserIdAsync(pending.UserId, cancellationToken);
            var refreshProtected = _protector.Protect(tokens.RefreshToken);
            var accessProtected = _protector.Protect(tokens.AccessToken);
            if (existing is null)
            {
                await _connections.AddAsync(
                    GoogleConnection.Create(
                        pending.UserId,
                        profile.Subject,
                        profile.Email,
                        refreshProtected,
                        accessProtected,
                        tokens.AccessTokenExpiresAt,
                        tokens.Scope,
                        client.Id),
                    cancellationToken);
            }
            else
            {
                await RemoveStaleFallbackGrantsAsync(existing, profile.Subject, client.Id, cancellationToken);
                existing.ReplaceCredentials(
                    profile.Subject,
                    profile.Email,
                    refreshProtected,
                    accessProtected,
                    tokens.AccessTokenExpiresAt,
                    tokens.Scope,
                    client.Id);
            }

            await _connections.SaveChangesAsync(cancellationToken);
            await TryEnsureDriveLayoutAsync(pending.UserId, tokens.AccessToken, cancellationToken);
            await _activity.WriteAsync(
                pending.UserId,
                "account",
                "gmail-connect",
                "Connected Gmail",
                $"Google account {profile.Email} is connected. Flexis can read and write Job Application sheets and Gmail for this user.",
                cancellationToken);
            return RedirectResult(pending, "connected");
        }
        catch (GoogleOAuthException)
        {
            return RedirectResult(pending, "error");
        }
    }

    public async Task DisconnectAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByUserIdAsync(userId, cancellationToken);
        if (connection is null)
        {
            return;
        }

        var email = connection.GoogleEmail;
        var refreshToken = _protector.Unprotect(connection.RefreshTokenProtected);
        await _oauth.RevokeAsync(refreshToken, cancellationToken);
        foreach (var grant in await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken))
        {
            await _oauth.RevokeAsync(_protector.Unprotect(grant.RefreshTokenProtected), cancellationToken);
        }

        _connections.Remove(connection);
        await _connections.SaveChangesAsync(cancellationToken);
        await _activity.WriteAsync(
            userId,
            "account",
            "gmail-disconnect",
            "Disconnected Gmail",
            string.IsNullOrWhiteSpace(email)
                ? "Google access was revoked. Job Application sheet actions stay disabled until Gmail is connected again."
                : $"Google account {email} was disconnected. Job Application sheet actions stay disabled until Gmail is connected again.",
            cancellationToken);
    }

    private GoogleConnectStartDto StartAuthorization(
        Guid userId,
        string returnUrl,
        OAuthConnectTarget target,
        string scopes,
        GoogleClientPair client)
    {
        var normalizedReturnUrl = NormalizeReturnUrl(returnUrl);
        var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var (verifier, challenge) = CreatePkce();
        _states.Save(
            state,
            new GoogleOAuthPending(userId, verifier, normalizedReturnUrl, target, scopes, client.Id),
            OAuthStateLifetime);
        return new GoogleConnectStartDto(_oauth.CreateAuthorizationUrl(state, challenge, scopes, client));
    }

    private async Task<string> CompleteFallbackLinkAsync(
        Guid userId,
        GoogleClientPair client,
        GoogleOAuthTokenSet tokens,
        GoogleUserInfo profile,
        CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByUserIdAsync(userId, cancellationToken);
        if (connection is null || client.Id is not Guid clientCredentialId)
        {
            return "error";
        }

        if (!string.Equals(connection.GoogleSubject, profile.Subject, StringComparison.Ordinal))
        {
            await _oauth.RevokeAsync(tokens.RefreshToken.Length > 0 ? tokens.RefreshToken : tokens.AccessToken, cancellationToken);
            return "fallback-mismatch";
        }

        if (string.IsNullOrWhiteSpace(tokens.RefreshToken))
        {
            throw new GoogleOAuthException("Google did not return a refresh token.");
        }

        var refreshProtected = _protector.Protect(tokens.RefreshToken);
        var accessProtected = _protector.Protect(tokens.AccessToken);
        var grants = await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken);
        var existing = grants.FirstOrDefault(grant => grant.GoogleClientCredentialId == clientCredentialId);
        if (existing is null)
        {
            await _grants.AddAsync(
                GoogleFallbackGrant.Create(
                    connection.Id,
                    clientCredentialId,
                    refreshProtected,
                    accessProtected,
                    tokens.AccessTokenExpiresAt),
                cancellationToken);
        }
        else
        {
            existing.ReplaceCredentials(refreshProtected, accessProtected, tokens.AccessTokenExpiresAt);
        }

        await _grants.SaveChangesAsync(cancellationToken);
        await _activity.WriteAsync(
            userId,
            "account",
            "gmail-fallback-link",
            "Linked fallback Google client",
            $"Google account {profile.Email} is linked to fallback client {client.Label}. Sheets requests switch to it when the main client hits its quota.",
            cancellationToken);
        return "fallback-linked";
    }

    private async Task RemoveStaleFallbackGrantsAsync(
        GoogleConnection connection,
        string newSubject,
        Guid? newMainClientId,
        CancellationToken cancellationToken)
    {
        var accountChanged = !string.Equals(connection.GoogleSubject, newSubject, StringComparison.Ordinal);
        foreach (var grant in await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken))
        {
            if (accountChanged || grant.GoogleClientCredentialId == newMainClientId)
            {
                await _oauth.RevokeAsync(_protector.Unprotect(grant.RefreshTokenProtected), cancellationToken);
                _grants.Remove(grant);
            }
        }
    }

    private async Task<IReadOnlyList<GoogleFallbackClientDto>> ListFallbackClientsAsync(
        GoogleConnection connection,
        CancellationToken cancellationToken)
    {
        var clients = await _clients.ListAsync(connection.UserId, cancellationToken);
        if (clients.Count <= 1 && connection.GoogleClientCredentialId is not null)
        {
            return [];
        }

        var grants = await _grants.ListByConnectionIdAsync(connection.Id, cancellationToken);
        return clients
            .Where(client => client.Id is not null)
            .Select(client => new GoogleFallbackClientDto(
                client.Id!.Value,
                client.Label,
                client.Id == connection.GoogleClientCredentialId,
                client.Id == connection.GoogleClientCredentialId
                    || grants.Any(grant => grant.GoogleClientCredentialId == client.Id),
                _cooldown.CoolingUntil(client.Id)))
            .ToList();
    }

    private async Task TryEnsureDriveLayoutAsync(
        Guid userId,
        string accessToken,
        CancellationToken cancellationToken)
    {
        try
        {
            await _driveLayout.EnsureAsync(userId, accessToken, cancellationToken);
        }
        catch (GoogleOAuthException)
        {
        }
        catch (ValidationFailedException)
        {
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
        }
    }

    private string NormalizeReturnUrl(string returnUrl)
    {
        if (!Uri.TryCreate(returnUrl, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
            || (uri.AbsolutePath != SettingsPath.OriginalString
                && uri.AbsolutePath != JobApplicationPath.OriginalString)
            || !string.IsNullOrEmpty(uri.Query)
            || !string.IsNullOrEmpty(uri.Fragment))
        {
            throw new ValidationFailedException("Return URL is not allowed.");
        }

        var origin = uri.GetLeftPart(UriPartial.Authority);
        if (!_frontendOrigins.Origins.Contains(origin, StringComparer.OrdinalIgnoreCase))
        {
            throw new ValidationFailedException("Return URL is not allowed.");
        }

        return origin + uri.AbsolutePath;
    }

    private string FallbackReturnUrl()
    {
        var origin = _frontendOrigins.Origins.Count > 0
            ? _frontendOrigins.Origins[0]
            : "http://127.0.0.1:5173";
        return origin + SettingsPath.OriginalString;
    }

    private string RedirectResult(GoogleOAuthPending pending, string result)
    {
        if (pending.Target == OAuthConnectTarget.MailCheck)
        {
            return MailConnectionService.AppendMailboxResult(pending.ReturnUrl, result);
        }

        return AppendResult(pending.ReturnUrl, result);
    }

    private static string AppendResult(string returnUrl, string result)
    {
        return $"{returnUrl}?google={Uri.EscapeDataString(result)}";
    }

    private static (string Verifier, string Challenge) CreatePkce()
    {
        var verifier = Base64Url(RandomNumberGenerator.GetBytes(32));
        var challenge = Base64Url(SHA256.HashData(System.Text.Encoding.ASCII.GetBytes(verifier)));
        return (verifier, challenge);
    }

    private static string Base64Url(byte[] bytes)
    {
        return Convert.ToBase64String(bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_');
    }
}
