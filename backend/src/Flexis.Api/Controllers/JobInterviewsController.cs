using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/job-application/interviews")]
public sealed class JobInterviewsController : ControllerBase
{
    [HttpGet]
    public Task<InterviewBoardDto> GetBoard([FromServices] JobInterviewService interviews, CancellationToken cancellationToken)
    {
        return interviews.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    [HttpGet("rows")]
    public Task<IReadOnlyList<InterviewRowOptionDto>> SearchRows(
        [FromQuery] string? q,
        [FromQuery] Guid? profileId,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.SearchRowsAsync(CurrentUserId(), q, profileId, cancellationToken);
    }

    [HttpPost]
    public Task<InterviewDto> Create(
        [FromBody] InterviewSaveRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.CreateAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public Task<InterviewDto> Update(
        Guid id,
        [FromBody] InterviewSaveRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.UpdateAsync(CurrentUserId(), id, request, cancellationToken);
    }

    [HttpPut("{id:guid}/status")]
    public Task<InterviewDto> SetStatus(
        Guid id,
        [FromBody] InterviewStatusRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.SetStatusAsync(CurrentUserId(), id, request.Status, cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        await interviews.DeleteAsync(CurrentUserId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("suggestions/{id:guid}/dismiss")]
    public async Task<IActionResult> Dismiss(
        Guid id,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        await interviews.DismissSuggestionAsync(CurrentUserId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/rejection/keep")]
    public Task<InterviewDto> KeepDespiteRejection(
        Guid id,
        [FromBody] InterviewKeepRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.KeepDespiteRejectionAsync(CurrentUserId(), id, request, cancellationToken);
    }

    [HttpPost("suggestions/{id:guid}/merge")]
    public Task<InterviewDto> Merge(
        Guid id,
        [FromBody] InterviewMergeRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.MergeSuggestionAsync(CurrentUserId(), id, request, cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
