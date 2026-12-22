using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/job-application/resume")]
public sealed class JobResumeController : ControllerBase
{
    [HttpGet]
    public Task<JobResumeBoardDto> Get(
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("owner-options")]
    public Task<JobResumeBoardDto> UpdateOwnerOptions(
        [FromBody] JobResumeOwnerOptionsWriteRequest request,
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.UpdateOwnerOptionsAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPut("profiles/{profileId:guid}")]
    public Task<JobResumeBoardDto> UpdateProfileResume(
        Guid profileId,
        [FromBody] JobResumeProfileWriteRequest request,
        [FromServices] JobResumeService resume,
        CancellationToken cancellationToken)
    {
        return resume.UpdateProfileResumeAsync(CurrentUserId(), profileId, request, cancellationToken);
    }

    [HttpGet("summary")]
    public Task<IReadOnlyList<JobResumeProfileSummaryDto>> GetSummary(
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetSummaryAsync(CurrentUserId(), cancellationToken);
    }

    [HttpGet("profiles/{profileId:guid}/listings")]
    public Task<JobResumeListingsDto> GetListings(
        Guid profileId,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetListingsAsync(CurrentUserId(), profileId, cancellationToken);
    }

    [HttpGet("profiles/{profileId:guid}/listings/content")]
    public Task<JobResumeContentDto> GetContent(
        Guid profileId,
        [FromQuery] string listingKey,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.GetContentAsync(CurrentUserId(), profileId, listingKey, cancellationToken);
    }

    [HttpPost("profiles/{profileId:guid}/generate")]
    public Task<JobResumeRunDto> Generate(
        Guid profileId,
        [FromBody] JobResumeGenerateRequest request,
        [FromServices] JobResumeGenerationService generation,
        CancellationToken cancellationToken)
    {
        return generation.StartAsync(CurrentUserId(), profileId, request, cancellationToken);
    }

    [HttpGet("runs")]
    public IReadOnlyList<JobResumeRunDto> ListRuns([FromServices] JobResumeGenerationService generation)
    {
        return generation.ListRuns(CurrentUserId());
    }

    [HttpPost("runs/{runId:guid}/cancel")]
    public JobResumeRunDto CancelRun(Guid runId, [FromServices] JobResumeGenerationService generation)
    {
        return generation.Cancel(CurrentUserId(), runId);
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

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
