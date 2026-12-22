using System.Security.Claims;
using Flexis.Application.Automation;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/automation")]
public sealed class AutomationController : ControllerBase
{
    [HttpGet("pipelines")]
    public Task<AutomationPipelinesDto> GetPipelines(
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.GetAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("pipelines/{pipelineId:guid}")]
    public Task<AutomationPipelinesDto> SavePipeline(
        Guid pipelineId,
        [FromBody] PipelineAutomationWriteRequest request,
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.SaveAsync(CurrentUserId(), pipelineId, request, cancellationToken);
    }

    [HttpPost("pipelines/run")]
    public Task<AutomationPipelinesDto> Run(
        [FromBody] AutomationRunRequest request,
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.RequestRunAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpGet("status-unlocks")]
    public Task<ProfileStatusUnlocksDto> ListStatusUnlocks(
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.ListAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost("status-unlocks")]
    public Task<ProfileStatusUnlocksDto> CreateStatusUnlock(
        [FromBody] ProfileStatusUnlockCreateRequest request,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.CreateAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPost("status-unlocks/{id:guid}/end")]
    public Task<ProfileStatusUnlocksDto> EndStatusUnlock(
        Guid id,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.EndAsync(CurrentUserId(), id, cancellationToken);
    }

    [HttpPost("status-unlocks/{id:guid}/extend")]
    public Task<ProfileStatusUnlocksDto> ExtendStatusUnlock(
        Guid id,
        [FromBody] ProfileStatusUnlockExtendRequest request,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.ExtendAsync(CurrentUserId(), id, request, cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
