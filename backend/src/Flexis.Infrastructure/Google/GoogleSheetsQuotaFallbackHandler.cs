using System.Net;
using System.Net.Http.Headers;
using Flexis.Application.Google;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Google;

/// <summary>
/// Resends a Sheets API request with a token from a fallback Google client when the current client's
/// quota is exhausted. Each client is tried at most once per request; when every client is exhausted the
/// original quota response is returned unchanged. A rejected (429) request was not applied, so resending
/// it is safe.
/// </summary>
internal sealed class GoogleSheetsQuotaFallbackHandler : DelegatingHandler
{
    private const string SheetsHost = "sheets.googleapis.com";
    private const int MaxFallbackAttempts = 8;

    private static readonly string[] QuotaReasons =
    [
        "rateLimitExceeded",
        "userRateLimitExceeded",
        "quotaExceeded",
        "RATE_LIMIT_EXCEEDED",
        "RESOURCE_EXHAUSTED",
    ];

    private readonly IServiceScopeFactory _scopes;
    private readonly GoogleAccessTokenRegistry _registry;
    private readonly GoogleClientCooldown _cooldown;
    private readonly ILogger<GoogleSheetsQuotaFallbackHandler> _logger;

    public GoogleSheetsQuotaFallbackHandler(
        IServiceScopeFactory scopes,
        GoogleAccessTokenRegistry registry,
        GoogleClientCooldown cooldown,
        ILogger<GoogleSheetsQuotaFallbackHandler> logger)
    {
        _scopes = scopes;
        _registry = registry;
        _cooldown = cooldown;
        _logger = logger;
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        if (!IsSheetsRequest(request)
            || request.Headers.Authorization is not { Scheme: "Bearer", Parameter: { Length: > 0 } accessToken }
            || !_registry.TryGetOwner(accessToken, out var owner)
            || owner is null)
        {
            return await base.SendAsync(request, cancellationToken);
        }

        var body = request.Content is null ? null : await request.Content.ReadAsByteArrayAsync(cancellationToken);
        var triedClientIds = new HashSet<Guid?> { owner.ClientCredentialId };
        HttpResponseMessage? lastQuotaResponse = null;

        if (!_cooldown.IsCooling(owner.ClientCredentialId))
        {
            var response = await base.SendAsync(request, cancellationToken);
            if (!await IsQuotaExceededAsync(response, cancellationToken))
            {
                return response;
            }

            _cooldown.MarkExhausted(owner.ClientCredentialId, RetryAfter(response));
            lastQuotaResponse = response;
        }

        for (var attempt = 0; attempt < MaxFallbackAttempts; attempt += 1)
        {
            var fallback = await GetFallbackTokenAsync(owner.GoogleConnectionId, triedClientIds, cancellationToken);
            if (fallback is null || !triedClientIds.Add(fallback.ClientCredentialId))
            {
                break;
            }

            var retry = CloneWithToken(request, body, fallback.AccessToken);
            var response = await base.SendAsync(retry, cancellationToken);
            if (!await IsQuotaExceededAsync(response, cancellationToken))
            {
                lastQuotaResponse?.Dispose();
                _logger.LogInformation(
                    "Sheets request for connection {ConnectionId} served by fallback Google client {ClientId}.",
                    owner.GoogleConnectionId,
                    fallback.ClientCredentialId);
                return response;
            }

            _cooldown.MarkExhausted(fallback.ClientCredentialId, RetryAfter(response));
            lastQuotaResponse?.Dispose();
            lastQuotaResponse = response;
        }

        if (lastQuotaResponse is not null)
        {
            _logger.LogWarning(
                "Every Google client is over its Sheets quota for connection {ConnectionId}.",
                owner.GoogleConnectionId);
            return lastQuotaResponse;
        }

        return await base.SendAsync(request, cancellationToken);
    }

    private async Task<GoogleSheetsFallbackToken?> GetFallbackTokenAsync(
        Guid connectionId,
        IReadOnlySet<Guid?> triedClientIds,
        CancellationToken cancellationToken)
    {
        using var scope = _scopes.CreateScope();
        var tokens = scope.ServiceProvider.GetRequiredService<GoogleAccessTokenService>();
        return await tokens.GetSheetsFallbackTokenAsync(connectionId, triedClientIds, cancellationToken);
    }

    private static bool IsSheetsRequest(HttpRequestMessage request)
    {
        return request.RequestUri is { } uri
            && string.Equals(uri.Host, SheetsHost, StringComparison.OrdinalIgnoreCase);
    }

    private static async Task<bool> IsQuotaExceededAsync(
        HttpResponseMessage response,
        CancellationToken cancellationToken)
    {
        if (response.StatusCode == HttpStatusCode.TooManyRequests)
        {
            return true;
        }

        if (response.StatusCode != HttpStatusCode.Forbidden)
        {
            return false;
        }

        await response.Content.LoadIntoBufferAsync(cancellationToken);
        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        return QuotaReasons.Any(reason => payload.Contains(reason, StringComparison.OrdinalIgnoreCase));
    }

    private static TimeSpan? RetryAfter(HttpResponseMessage response)
    {
        var retryAfter = response.Headers.RetryAfter;
        if (retryAfter?.Delta is { } delta)
        {
            return delta;
        }

        if (retryAfter?.Date is { } date)
        {
            return date - DateTimeOffset.UtcNow;
        }

        return null;
    }

    private static HttpRequestMessage CloneWithToken(HttpRequestMessage original, byte[]? body, string accessToken)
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
