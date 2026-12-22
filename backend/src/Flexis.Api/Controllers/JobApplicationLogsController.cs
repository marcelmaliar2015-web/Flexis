using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.Logs)]
[Route("api/job-application/logs")]
public sealed class JobApplicationLogsController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobApplicationLogPageDto> List(
        [FromServices] JobApplicationLogService logs,
        [FromQuery] int page,
        [FromQuery] int pageSize,
        [FromQuery] string? category,
        [FromQuery] string? q,
        CancellationToken cancellationToken)
    {
        return logs.ListAsync(
            CurrentGroupId(),
            new JobApplicationLogQuery(page, pageSize, category, q),
            cancellationToken);
    }
}
