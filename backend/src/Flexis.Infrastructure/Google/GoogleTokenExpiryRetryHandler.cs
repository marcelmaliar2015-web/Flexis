using System.Net;
using System.Net.Http.Headers;
using Flexis.Application.Google;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Google;

/// <summary>
/// Long runs (a jobright fetch, a pipeline update, resume generation) take one Google access token at the start
/// and keep using it. Google tokens live about an hour, so a run can outlive its token and get 401
/// "invalid authentication credentials" part-way through. When that happens, this handler issues a fresh token
/// for the same connection and Google client and resends the request once. A 401 request was not applied, so
/// resending it is safe.
/// </summary>
internal sealed class GoogleTokenExpiryRetryHandler : DelegatingHandler
{
    private readonly IServiceScopeFactory _scopes;
    private readonly GoogleAccessTokenRegistry _registry;
    private readonly ILogger<GoogleTokenExpiryRetryHandler> _logger;

    public GoogleTokenExpiryRetryHandler(
        IServiceScopeFactory scopes,
        GoogleAccessTokenRegistry registry,
        ILogger<GoogleTokenExpiryRetryHandler> logger)
    {
        _scopes = scopes;
        _registry = registry;
        _logger = logger;
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        if (request.Headers.Authorization is not { Scheme: "Bearer", Parameter: { Length: > 0 } accessToken })
        {
            return await base.SendAsync(request, cancellationToken);
        }

        // Buffer the body first so the request can be sent a second time.
        var body = request.Content is null ? null : await request.Content.ReadAsByteArrayAsync(cancellationToken);

        // This run's token already expired once and was replaced: use the replacement straight away.
        if (_registry.TryGetReplacement(accessToken, out var known) && known is not null)
        {
            return await base.SendAsync(Clone(request, body, known), cancellationToken);
        }

        var response = await base.SendAsync(request, cancellationToken);
        if (response.StatusCode != HttpStatusCode.Unauthorized
            || !_registry.TryGetOwnerForRefresh(accessToken, out var owner)
            || owner is null)
        {
            return response;
        }

        string? freshToken;
        using (var scope = _scopes.CreateScope())
        {
            var tokens = scope.ServiceProvider.GetRequiredService<GoogleAccessTokenService>();
            freshToken = await tokens.RefreshForOwnerAsync(owner, cancellationToken);
        }

        if (string.IsNullOrEmpty(freshToken) || string.Equals(freshToken, accessToken, StringComparison.Ordinal))
        {
            return response;
        }

        _logger.LogInformation(
            "Google token for connection {ConnectionId} expired mid-run; refreshed it and resent the request.",
            owner.GoogleConnectionId);
        _registry.RememberReplacement(accessToken, freshToken, DateTimeOffset.UtcNow.AddMinutes(50));
        response.Dispose();
        var retry = Clone(request, body, freshToken);
        return await base.SendAsync(retry, cancellationToken);
    }

    private static HttpRequestMessage Clone(HttpRequestMessage original, byte[]? body, string accessToken)
    {
        var clone = new HttpRequestMessage(original.Method, original.RequestUri)
        {
            Version = original.Version,
            VersionPolicy = original.VersionPolicy,
        };

        foreach (var header in original.Headers)
        {
            if (!string.Equals(header.Key, "Authorization", StringComparison.OrdinalIgnoreCase))
            {
                clone.Headers.TryAddWithoutValidation(header.Key, header.Value);
            }
        }

        if (body is not null && original.Content is not null)
        {
            clone.Content = new ByteArrayContent(body);
            foreach (var header in original.Content.Headers)
            {
                clone.Content.Headers.TryAddWithoutValidation(header.Key, header.Value);
            }
        }

        clone.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return clone;
    }
}
