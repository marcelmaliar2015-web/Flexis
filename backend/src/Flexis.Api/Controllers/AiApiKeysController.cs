using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Settings → API keys: named Claude/OpenAI keys and which feature uses which key.</summary>
[ApiController]
[PermissionArea(PermissionArea.Integrations, ReadFrom = [PermissionArea.MailCheck, PermissionArea.JobApplication, PermissionArea.Usage])]
[Route("api/ai-keys")]
public sealed class AiApiKeysController : FlexisControllerBase
{
    [HttpGet]
    public Task<AiApiKeyBoardDto> GetBoard([FromServices] AiApiKeyService keys, CancellationToken cancellationToken)
    {
        return keys.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost]
    public async Task<AiApiKeyBoardDto> Create(
        [FromBody] AiApiKeyCreateRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.CreateAsync(CurrentGroupId(), request, cancellationToken);
        return await keys.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public async Task<AiApiKeyBoardDto> Update(
        Guid id,
        [FromBody] AiApiKeyUpdateRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.UpdateAsync(CurrentGroupId(), id, request, cancellationToken);
        return await keys.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<AiApiKeyBoardDto> Delete(
        Guid id,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.DeleteAsync(CurrentGroupId(), id, cancellationToken);
        return await keys.GetBoardAsync(CurrentGroupId(), cancellationToken);
    }

    /// <summary>Models available to the key. Also used as the "Test" action.</summary>
    [HttpGet("{id:guid}/models")]
    public Task<AiModelsDto> Models(Guid id, [FromServices] AiApiKeyService keys, CancellationToken cancellationToken)
    {
        return keys.ListModelsAsync(CurrentGroupId(), id, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck)]
    [HttpPut("assignments/mail-check")]
    public Task<AiApiKeyBoardDto> AssignMailCheck(
        [FromBody] AiKeyAssignRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        return keys.AssignMailCheckAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication)]
    [HttpPut("assignments/resume-profiles/{profileId:guid}")]
    public Task<AiApiKeyBoardDto> AssignResumeProfile(
        Guid profileId,
        [FromBody] AiKeyAssignRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        return keys.AssignResumeProfileAsync(CurrentGroupId(), profileId, request, cancellationToken);
    }
}
