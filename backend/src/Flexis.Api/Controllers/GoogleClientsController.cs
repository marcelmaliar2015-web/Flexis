using Flexis.Api.Access;
using Flexis.Application.Google;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>The active group's own Google Cloud clients (ADR 061); empty means it uses Flexis's.</summary>
[ApiController]
[PermissionArea(PermissionArea.Integrations)]
[Route("api/google/clients")]
public sealed class GoogleClientsController : FlexisControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<GoogleClientItemDto>> List(
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.ListPublicAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost]
    public Task<GoogleClientItemDto> Create(
        [FromBody] SaveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.CreateAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public Task<GoogleClientItemDto> Update(
        Guid id,
        [FromBody] SaveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.UpdateAsync(CurrentGroupId(), id, request, cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        await clients.DeleteAsync(CurrentGroupId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/move")]
    public async Task<IReadOnlyList<GoogleClientItemDto>> Move(
        Guid id,
        [FromBody] MoveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        await clients.MoveAsync(CurrentGroupId(), id, request.Direction, cancellationToken);
        return await clients.ListPublicAsync(CurrentGroupId(), cancellationToken);
    }
}
