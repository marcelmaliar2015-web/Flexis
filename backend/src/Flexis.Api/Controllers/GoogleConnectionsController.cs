using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.Integrations, ReadFrom = [PermissionArea.JobApplication, PermissionArea.MailCheck, PermissionArea.Automation])]
[Route("api/google/connections")]
public sealed class GoogleConnectionsController : FlexisControllerBase
{
    [HttpGet]
    public Task<GoogleConnectionStatusDto> Get(
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        return connections.GetStatusAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPost("start")]
    public async Task<GoogleConnectStartDto> Start(
        [FromBody] GoogleConnectStartRequest request,
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        return await connections.StartConnectAsync(CurrentGroupId(), request, cancellationToken);
    }

    [AllowAnonymous]
    [HttpGet("callback")]
    public async Task<IActionResult> Callback(
        [FromQuery] string? code,
        [FromQuery] string? state,
        [FromQuery] string? error,
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        var location = await connections.CompleteCallbackAsync(code, state, error, cancellationToken);
        return Redirect(location);
    }

    [HttpPost("fallback-clients/{clientId:guid}/start")]
    public Task<GoogleConnectStartDto> StartFallbackLink(
        Guid clientId,
        [FromBody] GoogleConnectStartRequest request,
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        return connections.StartFallbackLinkAsync(CurrentGroupId(), clientId, request, cancellationToken);
    }

    [HttpDelete("fallback-clients/{clientId:guid}")]
    public async Task<IActionResult> UnlinkFallback(
        Guid clientId,
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        await connections.UnlinkFallbackAsync(CurrentGroupId(), clientId, cancellationToken);
        return NoContent();
    }

    [HttpDelete]
    public async Task<IActionResult> Disconnect(
        [FromServices] GoogleConnectionService connections,
        CancellationToken cancellationToken)
    {
        await connections.DisconnectAsync(CurrentGroupId(), cancellationToken);
        return NoContent();
    }
}
