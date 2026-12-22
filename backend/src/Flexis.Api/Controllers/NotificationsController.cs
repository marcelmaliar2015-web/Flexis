using Flexis.Api.Access;
using Flexis.Application.Groups;
using Flexis.Application.Notifications;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>The bell: the active group's notifications, the person's own read state and mutes (ADR 061).</summary>
[ApiController]
[GroupScoped]
[Route("api/notifications")]
public sealed class NotificationsController : FlexisControllerBase
{
    private readonly IGroupRepository _groups;

    public NotificationsController(IGroupRepository groups)
    {
        _groups = groups;
    }

    private static readonly IReadOnlyDictionary<string, PermissionArea> CategoryAreas = new Dictionary<string, PermissionArea>
    {
        ["interviews"] = PermissionArea.JobApplication,
        ["mail"] = PermissionArea.MailCheck,
        ["ai"] = PermissionArea.Usage,
        ["jobright"] = PermissionArea.JobApplication,
        ["automation"] = PermissionArea.Automation,
        ["resume"] = PermissionArea.JobApplication,
        ["integrations"] = PermissionArea.Integrations,
        ["sheets"] = PermissionArea.JobApplication
    };

    [HttpGet]
    public async Task<NotificationBoardDto> Get([FromServices] NotificationService notifications, CancellationToken cancellationToken)
    {
        return await notifications.GetAsync(await ScopeAsync(cancellationToken), cancellationToken);
    }

    [HttpPost("read")]
    public async Task<IActionResult> MarkRead(
        [FromBody] NotificationMarkRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        await notifications.MarkReadAsync(await ScopeAsync(cancellationToken), request, cancellationToken);
        return NoContent();
    }

    [HttpPost("dismiss")]
    public async Task<IActionResult> Dismiss(
        [FromBody] NotificationMarkRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        await notifications.DismissAsync(await ScopeAsync(cancellationToken), request, cancellationToken);
        return NoContent();
    }

    [HttpPut("preferences")]
    public async Task<NotificationBoardDto> SetPreferences(
        [FromBody] NotificationPreferencesRequest request,
        [FromServices] NotificationService notifications,
        CancellationToken cancellationToken)
    {
        return await notifications.SetPreferencesAsync(await ScopeAsync(cancellationToken), request, cancellationToken);
    }

    private async Task<NotificationScope> ScopeAsync(CancellationToken cancellationToken)
    {
        var access = Access;
        var groupCount = (await _groups.ListMembershipsForUserAsync(access.UserId, cancellationToken)).Count;
        var hidden = CategoryAreas
            .Where(pair => access.Level(pair.Value) == AccessLevel.Hidden)
            .Select(pair => pair.Key)
            .ToHashSet(StringComparer.Ordinal);
        // Pruning old read state is only safe when this view sees everything the person could ever see.
        var prune = hidden.Count == 0 && access.Role is not null && groupCount == 1 && !access.IsImpersonating;
        return new NotificationScope(access.UserId, access.GroupId, hidden, prune);
    }
}
