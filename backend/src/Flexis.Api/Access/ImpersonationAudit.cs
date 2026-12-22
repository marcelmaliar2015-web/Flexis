using Flexis.Application.Groups;

namespace Flexis.Api.Access;

/// <summary>
/// Records every state-changing request made with an impersonation token: method, path, status, time; never bodies
/// (ADR 061). Placed outside the exception handler so the final status code is known.
/// </summary>
public sealed class ImpersonationAuditMiddleware
{
    private readonly RequestDelegate _next;
    private readonly ILogger<ImpersonationAuditMiddleware> _logger;

    public ImpersonationAuditMiddleware(RequestDelegate next, ILogger<ImpersonationAuditMiddleware> logger)
    {
        _next = next;
        _logger = logger;
    }

    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await _next(context);
        }
        finally
        {
            var method = context.Request.Method;
            if (!HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) && !HttpMethods.IsOptions(method)
                && Guid.TryParse(context.User.FindFirst(AccessFilter.ImpersonationSessionClaim)?.Value, out var sessionId))
            {
                try
                {
                    // A fresh scope: the request's own DbContext may hold unsaved changes of a failed request.
                    using var scope = context.RequestServices.GetRequiredService<IServiceScopeFactory>().CreateScope();
                    await scope.ServiceProvider.GetRequiredService<ImpersonationService>().RecordAsync(
                        sessionId,
                        method,
                        context.Request.Path.Value ?? string.Empty,
                        context.Response.StatusCode,
                        CancellationToken.None);
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Impersonation audit write failed session={SessionId}", sessionId);
                }
            }
        }
    }
}
