using Flexis.Application.Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Authorize(Roles = "Admin")]
[Route("api/google/clients")]
public sealed class GoogleClientsController : ControllerBase
{
    [HttpGet]
    public Task<IReadOnlyList<GoogleClientItemDto>> List(
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.ListPublicAsync(cancellationToken);
    }

    [HttpPost]
    public Task<GoogleClientItemDto> Create(
        [FromBody] SaveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.CreateAsync(request, cancellationToken);
    }

    [HttpPut("{id:guid}")]
    public Task<GoogleClientItemDto> Update(
        Guid id,
        [FromBody] SaveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.UpdateAsync(id, request, cancellationToken);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(
        Guid id,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        await clients.DeleteAsync(id, cancellationToken);
        return NoContent();
    }

    [HttpPost("{id:guid}/move")]
    public async Task<IReadOnlyList<GoogleClientItemDto>> Move(
        Guid id,
        [FromBody] MoveGoogleClientRequest request,
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        await clients.MoveAsync(id, request.Direction, cancellationToken);
        return await clients.ListPublicAsync(cancellationToken);
    }
}
