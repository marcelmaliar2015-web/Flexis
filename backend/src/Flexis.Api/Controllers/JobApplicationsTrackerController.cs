using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, ReadFrom = [PermissionArea.Statistics])]
[Route("api/job-application/applications")]
public sealed class JobApplicationsTrackerController : FlexisControllerBase
{
    [HttpGet]
    public Task<ApplicationsBoardDto> Get(
        [FromQuery] Guid? profileId,
        [FromServices] JobApplicationTrackerService tracker,
        CancellationToken cancellationToken)
    {
        return tracker.GetAsync(CurrentGroupId(), profileId, cancellationToken);
    }
}
