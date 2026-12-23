using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Automation;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.Automation)]
[Route("api/automation")]
public sealed class AutomationController : FlexisControllerBase
{
    [HttpGet("pipelines")]
    public Task<AutomationPipelinesDto> GetPipelines(
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.GetAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "pipelines")]
    [HttpPut("pipelines/{pipelineId:guid}")]
    public Task<AutomationPipelinesDto> SavePipeline(
        Guid pipelineId,
        [FromBody] PipelineAutomationWriteRequest request,
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.SaveAsync(CurrentGroupId(), pipelineId, request, cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "pipelines")]
    [HttpPost("pipelines/run")]
    public Task<AutomationPipelinesDto> Run(
        [FromBody] AutomationRunRequest request,
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.RequestRunAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "pipelines")]
    [HttpPost("pipelines/run/cancel")]
    public Task<AutomationPipelinesDto> CancelRun(
        [FromServices] PipelineAutomationService automation,
        CancellationToken cancellationToken)
    {
        return automation.CancelRunAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "unlock")]
    [HttpGet("status-unlocks")]
    public Task<ProfileStatusUnlocksDto> ListStatusUnlocks(
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.ListAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "unlock")]
    [HttpPost("status-unlocks")]
    public Task<ProfileStatusUnlocksDto> CreateStatusUnlock(
        [FromBody] ProfileStatusUnlockCreateRequest request,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.CreateAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "unlock")]
    [HttpPost("status-unlocks/{id:guid}/end")]
    public Task<ProfileStatusUnlocksDto> EndStatusUnlock(
        Guid id,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.EndAsync(CurrentGroupId(), id, cancellationToken);
    }

    [PermissionArea(PermissionArea.Automation, Tab = "unlock")]
    [HttpPost("status-unlocks/{id:guid}/extend")]
    public Task<ProfileStatusUnlocksDto> ExtendStatusUnlock(
        Guid id,
        [FromBody] ProfileStatusUnlockExtendRequest request,
        [FromServices] ProfileStatusUnlockService unlocks,
        CancellationToken cancellationToken)
    {
        return unlocks.ExtendAsync(CurrentGroupId(), id, request, cancellationToken);
    }
}
