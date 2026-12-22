using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, ReadFrom = [PermissionArea.Automation])]
[Route("api/job-application/pipeline")]
public sealed class JobPipelineController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobPipelineBoardDto> Get(
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost]
    public async Task<ActionResult<JobPipelineEntryDto>> Create(
        [FromBody] JobPipelineWriteRequest request,
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        var created = await pipeline.CreateAsync(CurrentGroupId(), request, cancellationToken);
        return Created($"/api/job-application/pipeline/{created.Id}", created);
    }

    [HttpPut("{id:guid}")]
    public Task<JobPipelineEntryDto> Update(
        Guid id,
        [FromBody] JobPipelineWriteRequest request,
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.UpdateAsync(CurrentGroupId(), id, request, cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        await pipeline.DeleteAsync(CurrentGroupId(), id, cancellationToken);
        return NoContent();
    }

    [HttpDelete]
    public async Task<IActionResult> DeleteAll(
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        await pipeline.DeleteAllAsync(CurrentGroupId(), cancellationToken);
        return NoContent();
    }

    [HttpPost("update-all")]
    public Task<JobPipelineUpdateResultDto> ApplyAll(
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.ApplyAllAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("forward-all")]
    public Task<JobPipelineBatchForwardResultDto> ForwardAll(
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.ForwardAllAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("{id:guid}/update")]
    public Task<JobPipelineUpdateResultDto> Apply(
        Guid id,
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.ApplyAsync(CurrentGroupId(), id, cancellationToken);
    }

    [HttpPost("{id:guid}/forward")]
    public Task<JobPipelineForwardResultDto> Forward(
        Guid id,
        [FromServices] JobPipelineService pipeline,
        CancellationToken cancellationToken)
    {
        return pipeline.ForwardAsync(CurrentGroupId(), id, cancellationToken);
    }
}
