using Flexis.Api.Access;
using Flexis.Application.Microsoft;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>The active group's Microsoft client (ADR 061); none means it uses Flexis's.</summary>
[ApiController]
[PermissionArea(PermissionArea.Integrations)]
[Route("api/microsoft/client")]
public sealed class MicrosoftClientController : FlexisControllerBase
{
    [HttpGet]
    public Task<MicrosoftClientSettingsDto> Get(
        [FromServices] IMicrosoftClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.GetPublicAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPut]
    public async Task<ActionResult<MicrosoftClientSettingsDto>> Save(
        [FromBody] SaveMicrosoftClientSettingsRequest request,
        [FromServices] IMicrosoftClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        await clients.SaveAsync(CurrentGroupId(), request, cancellationToken);
        return await clients.GetPublicAsync(CurrentGroupId(), cancellationToken);
    }
}
