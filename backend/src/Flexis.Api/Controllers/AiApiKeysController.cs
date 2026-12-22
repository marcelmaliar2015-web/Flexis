using System.Security.Claims;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Settings → API keys: named Claude/OpenAI keys and which feature uses which key.</summary>
[ApiController]
[Route("api/ai-keys")]
public sealed class AiApiKeysController : ControllerBase
{
    [HttpGet]
    public Task<AiApiKeyBoardDto> GetBoard([FromServices] AiApiKeyService keys, CancellationToken cancellationToken)
    {
        return keys.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost]
    public async Task<AiApiKeyBoardDto> Create(
        [FromBody] AiApiKeyCreateRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.CreateAsync(CurrentUserId(), request, cancellationToken);
        return await keys.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public async Task<AiApiKeyBoardDto> Update(
        Guid id,
        [FromBody] AiApiKeyUpdateRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.UpdateAsync(CurrentUserId(), id, request, cancellationToken);
        return await keys.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<AiApiKeyBoardDto> Delete(
        Guid id,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        await keys.DeleteAsync(CurrentUserId(), id, cancellationToken);
        return await keys.GetBoardAsync(CurrentUserId(), cancellationToken);
    }

    /// <summary>Models available to the key. Also used as the "Test" action.</summary>
    [HttpGet("{id:guid}/models")]
    public Task<AiModelsDto> Models(Guid id, [FromServices] AiApiKeyService keys, CancellationToken cancellationToken)
    {
        return keys.ListModelsAsync(CurrentUserId(), id, cancellationToken);
    }

    [HttpPut("assignments/mail-check")]
    public Task<AiApiKeyBoardDto> AssignMailCheck(
        [FromBody] AiKeyAssignRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        return keys.AssignMailCheckAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPut("assignments/resume-profiles/{profileId:guid}")]
    public Task<AiApiKeyBoardDto> AssignResumeProfile(
        Guid profileId,
        [FromBody] AiKeyAssignRequest request,
        [FromServices] AiApiKeyService keys,
        CancellationToken cancellationToken)
    {
        return keys.AssignResumeProfileAsync(CurrentUserId(), profileId, request, cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
