using System.Security.Cryptography;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.Microsoft;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public sealed class MailConnectionService
{
    private static readonly TimeSpan OAuthStateLifetime = TimeSpan.FromMinutes(10);
    private static readonly Uri SettingsPath = new("/settings", UriKind.Relative);
    private static readonly Uri MailCheckPath = new("/mail-check", UriKind.Relative);

    private readonly IGoogleOAuthGateway _googleOAuth;
    private readonly IGoogleClientCredentialStore _googleClients;
    private readonly IMicrosoftOAuthGateway _microsoftOAuth;
    private readonly IGoogleOAuthStateStore _googleStates;
    private readonly IMicrosoftOAuthStateStore _microsoftStates;
    private readonly IGoogleTokenProtector _protector;
    private readonly IMailConnectionRepository _connections;
    private readonly IMailCheckScanStateRepository _scanStates;
    private readonly IFrontendOrigins _frontendOrigins;

    public MailConnectionService(
        IGoogleOAuthGateway googleOAuth,
        IGoogleClientCredentialStore googleClients,
        IMicrosoftOAuthGateway microsoftOAuth,
        IGoogleOAuthStateStore googleStates,
        IMicrosoftOAuthStateStore microsoftStates,
        IGoogleTokenProtector protector,
        IMailConnectionRepository connections,
        IMailCheckScanStateRepository scanStates,
        IFrontendOrigins frontendOrigins)
    {
        _googleOAuth = googleOAuth;
        _googleClients = googleClients;
        _microsoftOAuth = microsoftOAuth;
        _googleStates = googleStates;
        _microsoftStates = microsoftStates;
        _protector = protector;
        _connections = connections;
        _scanStates = scanStates;
        _frontendOrigins = frontendOrigins;
    }

    public async Task<MailMailboxStatusDto> GetStatusAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connections = await _connections.ListByUserIdAsync(userId, cancellationToken);
        var outlookAvailable = await _microsoftOAuth.IsConfiguredAsync(userId, cancellationToken);
        var scanStates = await _scanStates.ListByConnectionIdsAsync(
            userId,
            connections.Select(connection => connection.Id).ToList(),
            cancellationToken);
        var mailboxes = connections
            .Select(connection =>
            {
                scanStates.TryGetValue(connection.Id, out var scan);
                return new MailMailboxItemDto(
                    connection.Id,
                    ToProviderName(connection.Provider),
                    connection.Email,
                    connection.ConnectedAt,
                    scan?.CheckedNewestAt,
                    scan?.CheckedUntilAt,
                    scan?.LastScanAt,
                    scan?.ScanCaughtUp ?? false);
            })
            .ToList();
        return new MailMailboxStatusDto(outlookAvailable, mailboxes);
    }

    public async Task<MailConnectStartDto> StartGmailConnectAsync(
        Guid userId,
        MailConnectStartRequest request,
        CancellationToken cancellationToken)
    {
        if (!await _googleOAuth.IsConfiguredAsync(userId, cancellationToken))
        {
            throw new ValidationFailedException("An admin must save the Google Cloud client in Settings.");
        }

        var client = await _googleClients.GetPrimaryAsync(userId, cancellationToken)
            ?? throw new ValidationFailedException("An admin must save the Google Cloud client in Settings.");
        var returnUrl = NormalizeReturnUrl(request.ReturnUrl);
        var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var (verifier, challenge) = CreatePkce();
        _googleStates.Save(
            state,
            new GoogleOAuthPending(
                userId,
                verifier,
                returnUrl,
                OAuthConnectTarget.MailCheck,
                MailGmailScopes.Request,
                client.Id),
            OAuthStateLifetime);
        return new MailConnectStartDto(
            _googleOAuth.CreateAuthorizationUrl(state, challenge, MailGmailScopes.Request, client));
    }

    public async Task<MailConnectStartDto> StartOutlookConnectAsync(
        Guid userId,
        MailConnectStartRequest request,
        CancellationToken cancellationToken)
    {
        if (!await _microsoftOAuth.IsConfiguredAsync(userId, cancellationToken))
        {
            throw new ValidationFailedException("An admin must save the Microsoft client in Settings.");
        }

        var returnUrl = NormalizeReturnUrl(request.ReturnUrl);
        var state = Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var (verifier, challenge) = CreatePkce();
        _microsoftStates.Save(
            state,
            new MicrosoftOAuthPending(userId, verifier, returnUrl),
            OAuthStateLifetime);
        return new MailConnectStartDto(
            await _microsoftOAuth.CreateAuthorizationUrlAsync(
                userId,
                state,
                challenge,
                MailOutlookScopes.Request,
                cancellationToken));
    }

    public async Task CompleteGmailConnectAsync(
        Guid userId,
        GoogleOAuthTokenSet tokens,
        GoogleUserInfo profile,
        Guid? googleClientCredentialId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(tokens.RefreshToken))
        {
            throw new GoogleOAuthException("Google did not return a refresh token.");
        }

        await SaveGmailConnectionAsync(userId, tokens, profile, googleClientCredentialId, cancellationToken);
    }

    public async Task CompleteOutlookConnectAsync(
        Guid userId,
        MicrosoftOAuthTokenSet tokens,
        MicrosoftUserInfo profile,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(tokens.RefreshToken))
        {
            throw new MicrosoftOAuthException("Microsoft did not return a refresh token.");
        }

        var refreshProtected = _protector.Protect(tokens.RefreshToken);
        var accessProtected = _protector.Protect(tokens.AccessToken);
        var existing = await _connections.GetByUserProviderSubjectAsync(
            userId,
            MailProvider.Outlook,
            profile.Subject,
            cancellationToken);
        if (existing is null)
        {
            await _connections.AddAsync(
                MailConnection.CreateOutlook(
                    userId,
                    profile.Subject,
                    profile.Email,
                    refreshProtected,
                    accessProtected,
                    tokens.AccessTokenExpiresAt,
                    tokens.Scope),
                cancellationToken);
        }
        else
        {
            existing.ReplaceOutlookCredentials(
                profile.Subject,
                profile.Email,
                refreshProtected,
                accessProtected,
                tokens.AccessTokenExpiresAt,
                tokens.Scope);
        }

        await _connections.SaveChangesAsync(cancellationToken);
    }

    public async Task<string> CompleteOutlookCallbackAsync(
        string? code,
        string? state,
        string? error,
        CancellationToken cancellationToken)
    {
        var fallback = MailCheckFallbackReturnUrl(_frontendOrigins.Origins);
        if (string.IsNullOrWhiteSpace(state) || !_microsoftStates.TryTake(state, out var pending) || pending is null)
        {
            return AppendMailboxResult(fallback, "error");
        }

        if (!string.IsNullOrWhiteSpace(error))
        {
            var result = string.Equals(error, "access_denied", StringComparison.OrdinalIgnoreCase) ? "denied" : "error";
            return AppendMailboxResult(pending.ReturnUrl, result);
        }

        if (string.IsNullOrWhiteSpace(code))
        {
            return AppendMailboxResult(pending.ReturnUrl, "error");
        }

        try
        {
            var tokens = await _microsoftOAuth.ExchangeCodeAsync(pending.UserId, code, pending.CodeVerifier, cancellationToken);
            var profile = await _microsoftOAuth.GetUserInfoAsync(tokens.AccessToken, cancellationToken);
            await CompleteOutlookConnectAsync(pending.UserId, tokens, profile, cancellationToken);
            return AppendMailboxResult(pending.ReturnUrl, "connected");
        }
        catch (MicrosoftOAuthException exception)
        {
            return AppendMailboxResult(pending.ReturnUrl, "error", exception.Message);
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            return AppendMailboxResult(
                pending.ReturnUrl,
                "error",
                "Microsoft login timed out while finishing the connection. Check that this machine can reach login.microsoftonline.com, then try Add Outlook again.");
        }
        catch (HttpRequestException exception)
        {
            return AppendMailboxResult(
                pending.ReturnUrl,
                "error",
                $"Microsoft login could not finish: {exception.Message}");
        }
    }

    public async Task DisconnectAsync(Guid userId, Guid connectionId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetByIdForUserAsync(userId, connectionId, cancellationToken);
        if (connection is null)
        {
            return;
        }

        if (connection.Provider == MailProvider.Gmail)
        {
            var refreshToken = _protector.Unprotect(connection.RefreshTokenProtected);
            await _googleOAuth.RevokeAsync(refreshToken, cancellationToken);
        }

        _connections.Remove(connection);
        await _connections.SaveChangesAsync(cancellationToken);
    }

    public static string AppendMailboxResult(string returnUrl, string result, string? reason = null)
    {
        var url = $"{returnUrl}?mailbox={Uri.EscapeDataString(result)}";
        if (!string.IsNullOrWhiteSpace(reason))
        {
            url += $"&mailboxReason={Uri.EscapeDataString(reason)}";
        }

        return url;
    }

    public static string MailCheckFallbackReturnUrl(IReadOnlyList<string> origins)
    {
        var origin = origins.Count > 0 ? origins[0] : "http://127.0.0.1:5173";
        return origin + SettingsPath.OriginalString;
    }

    public static IReadOnlyList<MailMailboxItemDto> ToMailboxItems(IReadOnlyList<MailConnection> connections)
    {
        return connections
            .Select(connection => new MailMailboxItemDto(
                connection.Id,
                ToProviderName(connection.Provider),
                connection.Email,
                connection.ConnectedAt,
                null,
                null,
                null,
                false))
            .ToList();
    }

    public static string ToProviderName(MailProvider provider)
    {
        return provider switch
        {
            MailProvider.Gmail => "gmail",
            MailProvider.Outlook => "outlook",
            _ => "unknown",
        };
    }

    private async Task SaveGmailConnectionAsync(
        Guid userId,
        GoogleOAuthTokenSet tokens,
        GoogleUserInfo profile,
        Guid? googleClientCredentialId,
        CancellationToken cancellationToken)
    {
        var refreshProtected = _protector.Protect(tokens.RefreshToken);
        var accessProtected = _protector.Protect(tokens.AccessToken);
        var existing = await _connections.GetByUserProviderSubjectAsync(
            userId,
            MailProvider.Gmail,
            profile.Subject,
            cancellationToken);
        if (existing is null)
        {
            await _connections.AddAsync(
                MailConnection.CreateGmail(
                    userId,
                    profile.Subject,
                    profile.Email,
                    refreshProtected,
                    accessProtected,
                    tokens.AccessTokenExpiresAt,
                    tokens.Scope,
                    googleClientCredentialId),
                cancellationToken);
        }
        else
        {
            existing.ReplaceGmailCredentials(
                profile.Subject,
                profile.Email,
                refreshProtected,
                accessProtected,
                tokens.AccessTokenExpiresAt,
                tokens.Scope,
                googleClientCredentialId);
        }

        await _connections.SaveChangesAsync(cancellationToken);
    }

    private string NormalizeReturnUrl(string returnUrl)
    {
        if (!Uri.TryCreate(returnUrl, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps)
            || (uri.AbsolutePath != SettingsPath.OriginalString
                && uri.AbsolutePath != MailCheckPath.OriginalString)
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
