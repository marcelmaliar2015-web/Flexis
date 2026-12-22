using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/job-application/applications")]
public sealed class JobApplicationsTrackerController : ControllerBase
{
    [HttpGet]
    public Task<ApplicationsBoardDto> Get(
        [FromQuery] Guid? profileId,
        [FromServices] JobApplicationTrackerService tracker,
        CancellationToken cancellationToken)
    {
        return tracker.GetAsync(CurrentUserId(), profileId, cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
