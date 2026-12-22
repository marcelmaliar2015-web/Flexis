using System.Net;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Google;

/// <summary>
/// Google APIs sometimes answer 503 "The service is currently unavailable" (or 500/502/504) for a few seconds.
/// Google asks clients to retry these with exponential backoff, so this handler does that instead of showing
/// the error. 503 means Google did not process the request, so every method is retried on 503. Other 5xx
/// answers are retried only for reads and full-range writes (GET/PUT), where sending twice changes nothing.
/// </summary>
internal sealed class GoogleTransientRetryHandler : DelegatingHandler
{
    private static readonly TimeSpan[] Delays =
    [
        TimeSpan.FromSeconds(1),
        TimeSpan.FromSeconds(3),
        TimeSpan.FromSeconds(8),
    ];

    private readonly ILogger<GoogleTransientRetryHandler> _logger;

    public GoogleTransientRetryHandler(ILogger<GoogleTransientRetryHandler> logger)
    {
        _logger = logger;
    }

    protected override async Task<HttpResponseMessage> SendAsync(
        HttpRequestMessage request,
        CancellationToken cancellationToken)
    {
        var body = request.Content is null ? null : await request.Content.ReadAsByteArrayAsync(cancellationToken);
        var response = await base.SendAsync(request, cancellationToken);
        for (var attempt = 0; attempt < Delays.Length && ShouldRetry(request.Method, response.StatusCode); attempt++)
        {
            var delay = Delays[attempt] + TimeSpan.FromMilliseconds(Random.Shared.Next(0, 500));
            _logger.LogWarning(
                "Google answered {Status} for {Method} {Host}{Path}; retrying in {Delay:0.0}s (attempt {Attempt}).",
                (int)response.StatusCode,
                request.Method,
                request.RequestUri?.Host,
                request.RequestUri?.AbsolutePath,
                delay.TotalSeconds,
                attempt + 1);
            response.Dispose();
            await Task.Delay(delay, cancellationToken);
            response = await base.SendAsync(Clone(request, body), cancellationToken);
        }

        return response;
    }

    private static bool ShouldRetry(HttpMethod method, HttpStatusCode status)
    {
        if (status == HttpStatusCode.ServiceUnavailable)
        {
            return true;
        }

        var safe = method == HttpMethod.Get || method == HttpMethod.Put;
        return safe && status is HttpStatusCode.InternalServerError
            or HttpStatusCode.BadGateway
            or HttpStatusCode.GatewayTimeout;
    }

    private static HttpRequestMessage Clone(HttpRequestMessage original, byte[]? body)
    {
        var clone = new HttpRequestMessage(original.Method, original.RequestUri)
        {
            Version = original.Version,
            VersionPolicy = original.VersionPolicy,
        };

        foreach (var header in original.Headers)
        {
            clone.Headers.TryAddWithoutValidation(header.Key, header.Value);
        }

        if (body is not null && original.Content is not null)
        {
            clone.Content = new ByteArrayContent(body);
            foreach (var header in original.Content.Headers)
            {
                clone.Content.Headers.TryAddWithoutValidation(header.Key, header.Value);
            }
        }

        return clone;
    }
}
