using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>AI usage and cost across every key and feature (the Usage page).</summary>
[ApiController]
[PermissionArea(PermissionArea.Usage)]
[Route("api/usage")]
public sealed class UsageController : FlexisControllerBase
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
            CurrentGroupId(),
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
            CurrentGroupId(),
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
}
