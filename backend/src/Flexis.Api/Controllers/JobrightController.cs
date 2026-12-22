using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication.Jobright;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, ReadFrom = [PermissionArea.Automation])]
[Route("api/job-application/jobright")]
public sealed class JobrightController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobrightStatusDto> Get([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.GetAsync(CurrentGroupId(), cancellationToken);
    }

    /// <summary>Statistics → jobright: fetch-run history and how jobright listings did on profile sheets.</summary>
    [PermissionArea(PermissionArea.Statistics, ReadFrom = [PermissionArea.JobApplication])]
    [HttpGet("statistics")]
    public Task<JobrightStatisticsDto> Statistics(
        [FromServices] JobrightStatisticsService statistics,
        CancellationToken cancellationToken)
    {
        return statistics.GetAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPut("session")]
    public Task<JobrightStatusDto> SaveSession(
        [FromBody] JobrightSessionRequest request,
        [FromServices] JobrightService jobright,
        CancellationToken cancellationToken)
    {
        return jobright.SaveSessionAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPost("session/check")]
    public Task<JobrightStatusDto> CheckSession([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.CheckSessionAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpDelete("session")]
    public Task<JobrightStatusDto> ClearSession([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.ClearSessionAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPut("settings")]
    public Task<JobrightStatusDto> SaveSettings(
        [FromBody] JobrightSettingsRequest request,
        [FromServices] JobrightService jobright,
        CancellationToken cancellationToken)
    {
        return jobright.SaveSettingsAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpDelete("history")]
    public Task<JobrightStatusDto> ClearHistory([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.ClearHistoryAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("run")]
    public Task<JobrightStatusDto> Run([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.RequestRunAsync(CurrentGroupId(), cancellationToken);
    }
}
