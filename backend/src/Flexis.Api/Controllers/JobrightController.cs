using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication.Jobright;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/job-application/jobright")]
public sealed class JobrightController : ControllerBase
{
    [HttpGet]
    public Task<JobrightStatusDto> Get([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.GetAsync(CurrentUserId(), cancellationToken);
    }

    /// <summary>Statistics → jobright: fetch-run history and how jobright listings did on profile sheets.</summary>
    [HttpGet("statistics")]
    public Task<JobrightStatisticsDto> Statistics(
        [FromServices] JobrightStatisticsService statistics,
        CancellationToken cancellationToken)
    {
        return statistics.GetAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("session")]
    public Task<JobrightStatusDto> SaveSession(
        [FromBody] JobrightSessionRequest request,
        [FromServices] JobrightService jobright,
        CancellationToken cancellationToken)
    {
        return jobright.SaveSessionAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPost("session/check")]
    public Task<JobrightStatusDto> CheckSession([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.CheckSessionAsync(CurrentUserId(), cancellationToken);
    }

    [HttpDelete("session")]
    public Task<JobrightStatusDto> ClearSession([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.ClearSessionAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("settings")]
    public Task<JobrightStatusDto> SaveSettings(
        [FromBody] JobrightSettingsRequest request,
        [FromServices] JobrightService jobright,
        CancellationToken cancellationToken)
    {
        return jobright.SaveSettingsAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpDelete("history")]
    public Task<JobrightStatusDto> ClearHistory([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.ClearHistoryAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost("run")]
    public Task<JobrightStatusDto> Run([FromServices] JobrightService jobright, CancellationToken cancellationToken)
    {
        return jobright.RequestRunAsync(CurrentUserId(), cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
