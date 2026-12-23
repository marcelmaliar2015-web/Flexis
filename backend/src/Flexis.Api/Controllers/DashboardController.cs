using Flexis.Api.Access;
using Flexis.Application.Dashboard;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Dashboard summary cards. Each section is filled only when the member can see its source tab.</summary>
[ApiController]
[GroupScoped]
[Route("api/dashboard")]
public sealed class DashboardController : FlexisControllerBase
{
    [HttpGet("summary")]
    public Task<DashboardSummaryDto> GetSummary([FromServices] DashboardSummaryService summary, [FromQuery] Guid? profileId, CancellationToken cancellationToken) =>
        summary.GetAsync(
            CurrentGroupId(),
            financial: Access.TabLevel(PermissionArea.JobApplication, "financial") >= AccessLevel.View,
            timeToApply: Access.TabLevel(PermissionArea.JobApplication, "applications") >= AccessLevel.View,
            aiSpend: Access.Level(PermissionArea.Usage) >= AccessLevel.View,
            cancellationToken,
            profileId);
}
