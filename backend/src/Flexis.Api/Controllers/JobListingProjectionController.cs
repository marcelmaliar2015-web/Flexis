using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication)]
[Route("api/job-application/listings")]
public sealed class JobListingProjectionController : FlexisControllerBase
{
    // Refreshes Flexis' own read cache from the sheets; every reader's background sync calls it (ADR 061).
    [HttpPost("sync")]
    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View)]
    public Task<JobListingSyncResultDto> SyncDirty(
        [FromServices] JobListingProjectionService projections,
        CancellationToken cancellationToken)
    {
        return projections.SyncDirtyAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("reindex")]
    public Task<JobListingSyncResultDto> Reindex(
        [FromServices] JobListingProjectionService projections,
        CancellationToken cancellationToken)
    {
        return projections.ReindexAllAsync(CurrentGroupId(), cancellationToken);
    }
}
