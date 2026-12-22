using Flexis.Api.Access;
using Flexis.Application.Google;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.Integrations)]
[Route("api/google/client")]
public sealed class GoogleClientController : FlexisControllerBase
{
    [HttpGet]
    public Task<GoogleClientSettingsDto> Get(
        [FromServices] IGoogleClientCredentialStore clients,
        CancellationToken cancellationToken)
    {
        return clients.GetPublicAsync(CurrentGroupId(), cancellationToken);
    }
}
