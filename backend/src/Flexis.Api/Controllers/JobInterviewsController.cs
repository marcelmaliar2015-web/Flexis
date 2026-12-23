using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, Tab = "interviews")]
[Route("api/job-application/interviews")]
public sealed class JobInterviewsController : FlexisControllerBase
{
    [HttpGet]
    public Task<InterviewBoardDto> GetBoard([FromServices] JobInterviewService interviews, CancellationToken cancellationToken)
    {
        return interviews.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpGet("rows")]
    public Task<IReadOnlyList<InterviewRowOptionDto>> SearchRows(
        [FromQuery] string? q,
        [FromQuery] Guid? profileId,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.SearchRowsAsync(CurrentGroupId(), q, profileId, cancellationToken);
    }

    [HttpPost]
    public Task<InterviewDto> Create(
        [FromBody] InterviewSaveRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.CreateAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public Task<InterviewDto> Update(
        Guid id,
        [FromBody] InterviewSaveRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.UpdateAsync(CurrentGroupId(), id, request, cancellationToken);
    }

    [HttpPut("{id:guid}/status")]
    public Task<InterviewDto> SetStatus(
        Guid id,
        [FromBody] InterviewStatusRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.SetStatusAsync(CurrentGroupId(), id, request.Status, cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        await interviews.DeleteAsync(CurrentGroupId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("suggestions/{id:guid}/dismiss")]
    public async Task<IActionResult> Dismiss(
        Guid id,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        await interviews.DismissSuggestionAsync(CurrentGroupId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/rejection/keep")]
    public Task<InterviewDto> KeepDespiteRejection(
        Guid id,
        [FromBody] InterviewKeepRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.KeepDespiteRejectionAsync(CurrentGroupId(), id, request, cancellationToken);
    }

    [HttpPost("suggestions/{id:guid}/merge")]
    public Task<InterviewDto> Merge(
        Guid id,
        [FromBody] InterviewMergeRequest request,
        [FromServices] JobInterviewService interviews,
        CancellationToken cancellationToken)
    {
        return interviews.MergeSuggestionAsync(CurrentGroupId(), id, request, cancellationToken);
    }
}
