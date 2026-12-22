using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.Notifications;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/notifications")]
public sealed class NotificationsController : ControllerBase
{
    [HttpGet]
    public Task<NotificationBoardDto> Get([FromServices] NotificationService notifications, CancellationToken cancellationToken)
    {
        return notifications.GetAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost("read")]
    public async Task<IActionResult> MarkRead(
        [FromBody] NotificationMarkRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        await notifications.MarkReadAsync(CurrentUserId(), request, cancellationToken);
        return NoContent();
    }

    [HttpPost("dismiss")]
    public async Task<IActionResult> Dismiss(
        [FromBody] NotificationMarkRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        await notifications.DismissAsync(CurrentUserId(), request, cancellationToken);
        return NoContent();
    }

    [HttpPut("preferences")]
    public Task<NotificationBoardDto> SetPreferences(
        [FromBody] NotificationPreferencesRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        return notifications.SetPreferencesAsync(CurrentUserId(), request, cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
