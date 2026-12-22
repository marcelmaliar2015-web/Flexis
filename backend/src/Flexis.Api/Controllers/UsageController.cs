using System.Security.Claims;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>AI usage and cost across every key and feature (the Usage page).</summary>
[ApiController]
[Route("api/usage")]
public sealed class UsageController : ControllerBase
{
    [HttpGet("summary")]
    public Task<AiUsageSummaryDto> Summary(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] string? key,
        [FromQuery] string? feature,
        [FromQuery] string? purpose,
        [FromQuery] string? model,
        [FromQuery] Guid? profileId,
        [FromQuery] string? range,
        [FromQuery] string? granularity,
        [FromQuery] string? tz,
        [FromServices] AiUsageService usage,
        CancellationToken cancellationToken)
    {
        return usage.GetSummaryAsync(
            CurrentUserId(),
            AiUsageService.WithRange(Filter(from, to, key, feature, purpose, model, profileId, null), range, tz),
            granularity,
            tz,
            cancellationToken);
    }

    [HttpGet("events")]
    public Task<AiUsageEventPageDto> Events(
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        [FromQuery] string? key,
        [FromQuery] string? feature,
        [FromQuery] string? purpose,
        [FromQuery] string? model,
        [FromQuery] Guid? profileId,
        [FromQuery] string? q,
        [FromQuery] string? range,
        [FromQuery] string? tz,
        [FromQuery] int page,
        [FromQuery] int pageSize,
        [FromServices] AiUsageService usage,
        CancellationToken cancellationToken)
    {
        return usage.GetEventsAsync(
            CurrentUserId(),
            AiUsageService.WithRange(Filter(from, to, key, feature, purpose, model, profileId, q), range, tz),
            page,
            pageSize == 0 ? 50 : pageSize,
            cancellationToken);
    }

    private static AiUsageFilter Filter(
        DateTimeOffset? from,
        DateTimeOffset? to,
        string? key,
        string? feature,
        string? purpose,
        string? model,
        Guid? profileId,
        string? q)
    {
        var noKey = string.Equals(key, "none", StringComparison.Ordinal);
        Guid? keyId = !noKey && Guid.TryParse(key, out var parsed) ? parsed : null;
        return new AiUsageFilter(from, to, keyId, noKey, feature, purpose, model, profileId, q);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
