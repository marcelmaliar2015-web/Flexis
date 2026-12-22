using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, ReadFrom = [PermissionArea.Automation])]
[Route("api/job-application/resume")]
public sealed class JobResumeController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobResumeBoardDto> Get(
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPut("owner-options")]
    public Task<JobResumeBoardDto> UpdateOwnerOptions(
        [FromBody] JobResumeOwnerOptionsWriteRequest request,
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.UpdateOwnerOptionsAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpPut("profiles/{profileId:guid}")]
    public Task<JobResumeBoardDto> UpdateProfileResume(
        Guid profileId,
        [FromBody] JobResumeProfileWriteRequest request,
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.UpdateProfileResumeAsync(CurrentGroupId(), profileId, request, cancellationToken);
    }

    [HttpGet("summary")]
    public Task<IReadOnlyList<JobResumeProfileSummaryDto>> GetSummary(
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetSummaryAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpGet("profiles/{profileId:guid}/listings")]
    public Task<JobResumeListingsDto> GetListings(
        Guid profileId,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetListingsAsync(CurrentGroupId(), profileId, cancellationToken);
    }

    [HttpGet("profiles/{profileId:guid}/listings/content")]
    public Task<JobResumeContentDto> GetContent(
        Guid profileId,
        [FromQuery] string listingKey,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetContentAsync(CurrentGroupId(), profileId, listingKey, cancellationToken);
    }

    [HttpPost("profiles/{profileId:guid}/generate")]
    public Task<JobResumeRunDto> Generate(
        Guid profileId,
        [FromBody] JobResumeGenerateRequest request,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.StartAsync(CurrentGroupId(), profileId, request, cancellationToken);
    }

    /// <summary>
    /// Active runs and those finished in the last 30 minutes. Ops: a run with state "running" is in flight; it is
    /// stored (job_resume_runs) and resumes after a restart.
    /// </summary>
    [HttpGet("runs")]
    public Task<IReadOnlyList<JobResumeRunDto>> ListRuns(
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.ListRunsAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("runs/{runId:guid}/cancel")]
    public Task<JobResumeRunDto> CancelRun(
        Guid runId,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.CancelAsync(CurrentGroupId(), runId, cancellationToken);
    }

    /// <summary>
    /// Page 1 of a fictional sample resume in the given style. Anonymous so a plain img tag can load it:
    /// the image holds no user data.
    /// </summary>
    [AllowAnonymous]
    [HttpGet("styles/{styleId:int}/preview")]
    [ResponseCache(Duration = 86400, Location = ResponseCacheLocation.Any)]
    public IActionResult StylePreview(int styleId, [FromServices] JobResumeGenerationService generation)
    {
        return File(generation.RenderStylePreview(styleId), "image/png");
    }
}
