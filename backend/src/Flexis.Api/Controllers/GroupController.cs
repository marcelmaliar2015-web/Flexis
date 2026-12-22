using Flexis.Api.Access;
using Flexis.Application.Common;
using Flexis.Application.Desktop;
using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>
/// The active group (ADR 061): its settings, and for its Admins the members, their roles, per-area permissions and
/// desktop devices.
/// </summary>
[ApiController]
[GroupAdmin]
[Route("api/group")]
public sealed class GroupController : FlexisControllerBase
{
    private readonly GroupMembersService _members;

    public GroupController(GroupMembersService members)
    {
        _members = members;
    }

    [GroupScoped]
    [HttpGet("settings")]
    public Task<GroupSettingsDto> GetSettings(CancellationToken cancellationToken)
    {
        return _members.GetSettingsAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPut("settings")]
    public Task<GroupSettingsDto> UpdateSettings(
        [FromBody] UpdateGroupSettingsRequest request,
        CancellationToken cancellationToken)
    {
        return _members.UpdateSettingsAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpGet("members")]
    public Task<IReadOnlyList<MemberDto>> ListMembers(CancellationToken cancellationToken)
    {
        return _members.ListAsync(CurrentGroupId(), cancellationToken);
    }

    /// <summary>Adds a user who already has an account.</summary>
    [NotWhileImpersonating]
    [HttpPost("members")]
    public Task<MemberDto> AddMember([FromBody] AddMemberRequest request, CancellationToken cancellationToken)
    {
        return _members.AddExistingAsync(CurrentGroupId(), request, cancellationToken);
    }

    /// <summary>Creates a new account directly in this group.</summary>
    [NotWhileImpersonating]
    [HttpPost("members/new")]
    public Task<MemberDto> CreateMember([FromBody] CreateMemberRequest request, CancellationToken cancellationToken)
    {
        return _members.CreateAsync(CurrentGroupId(), request, cancellationToken);
    }

    [NotWhileImpersonating]
    [HttpPut("members/{userId:guid}")]
    public Task<MemberDto> UpdateMember(
        Guid userId,
        [FromBody] UpdateMemberRequest request,
        CancellationToken cancellationToken)
    {
        return _members.UpdateAsync(CurrentGroupId(), userId, request, cancellationToken);
    }

    [NotWhileImpersonating]
    [HttpDelete("members/{userId:guid}")]
    public async Task<IActionResult> RemoveMember(Guid userId, CancellationToken cancellationToken)
    {
        await _members.RemoveAsync(CurrentGroupId(), userId, cancellationToken);
        return NoContent();
    }

    [HttpGet("members/{userId:guid}/devices")]
    public async Task<IReadOnlyList<DesktopDeviceDto>> MemberDevices(
        Guid userId,
        [FromServices] DesktopService desktop,
        CancellationToken cancellationToken)
    {
        await RequireMemberAsync(userId, cancellationToken);
        return await desktop.ListDevicesAsync(userId, cancellationToken);
    }

    [NotWhileImpersonating]
    [HttpDelete("members/{userId:guid}/devices/{deviceId:guid}")]
    public async Task<IActionResult> RevokeMemberDevice(
        Guid userId,
        Guid deviceId,
        [FromServices] DesktopService desktop,
        CancellationToken cancellationToken)
    {
        await RequireMemberAsync(userId, cancellationToken);
        await desktop.RevokeDeviceAsync(userId, deviceId, cancellationToken);
        return NoContent();
    }

    private async Task RequireMemberAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (!await _members.IsMemberAsync(CurrentGroupId(), userId, cancellationToken))
        {
            throw new NotFoundException("This user is not a member of the group.");
        }
    }
}
