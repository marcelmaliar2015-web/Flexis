using Flexis.Api.Access;
using Flexis.Application.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Super Admin (ADR 061): all groups, all users, memberships, impersonation and its audit log.</summary>
[ApiController]
[SuperAdmin]
[NotWhileImpersonating]
[Route("api/admin")]
public sealed class AdminController : FlexisControllerBase
{
    private readonly AdministrationService _admin;

    public AdminController(AdministrationService admin)
    {
        _admin = admin;
    }

    [HttpGet("groups")]
    public Task<IReadOnlyList<AdminGroupDto>> ListGroups(CancellationToken cancellationToken) =>
        _admin.ListGroupsAsync(cancellationToken);

    [HttpPost("groups")]
    public Task<AdminGroupDto> CreateGroup([FromBody] CreateGroupRequest request, CancellationToken cancellationToken) =>
        _admin.CreateGroupAsync(request, cancellationToken);

    [HttpPut("groups/{id:guid}")]
    public Task<AdminGroupDto> UpdateGroup(
        Guid id,
        [FromBody] UpdateGroupSettingsRequest request,
        CancellationToken cancellationToken) =>
        _admin.UpdateGroupAsync(id, request, cancellationToken);

    [HttpDelete("groups/{id:guid}")]
    public async Task<IActionResult> DeleteGroup(Guid id, CancellationToken cancellationToken)
    {
        await _admin.DeleteGroupAsync(id, cancellationToken);
        return NoContent();
    }

    [HttpGet("users")]
    public Task<IReadOnlyList<AdminUserDto>> ListUsers(CancellationToken cancellationToken) =>
        _admin.ListUsersAsync(cancellationToken);

    [HttpPost("users")]
    public Task<AdminUserDto> CreateUser([FromBody] AdminCreateUserRequest request, CancellationToken cancellationToken) =>
        _admin.CreateUserAsync(request, cancellationToken);

    [HttpPut("users/{id:guid}")]
    public Task<AdminUserDto> UpdateUser(
        Guid id,
        [FromBody] AdminUpdateUserRequest request,
        CancellationToken cancellationToken) =>
        _admin.UpdateUserAsync(CurrentUserId(), id, request, cancellationToken);

    [HttpDelete("users/{id:guid}")]
    public async Task<IActionResult> DeleteUser(Guid id, CancellationToken cancellationToken)
    {
        await _admin.DeleteUserAsync(CurrentUserId(), id, cancellationToken);
        return NoContent();
    }

    [HttpPut("users/{id:guid}/memberships/{groupId:guid}")]
    public Task<AdminUserDto> SetMembership(
        Guid id,
        Guid groupId,
        [FromBody] AdminSetMembershipRequest request,
        CancellationToken cancellationToken) =>
        _admin.SetMembershipAsync(id, groupId, request, cancellationToken);

    [HttpDelete("users/{id:guid}/memberships/{groupId:guid}")]
    public Task<AdminUserDto> RemoveMembership(Guid id, Guid groupId, CancellationToken cancellationToken) =>
        _admin.RemoveMembershipAsync(id, groupId, cancellationToken);

    /// <summary>"View as": a one-hour token for the user, audited (ADR 061).</summary>
    [HttpPost("users/{id:guid}/impersonate")]
    public Task<ImpersonationStartDto> Impersonate(
        Guid id,
        [FromBody] StartImpersonationRequest? request,
        [FromServices] ImpersonationService impersonation,
        CancellationToken cancellationToken) =>
        impersonation.StartAsync(
            CurrentUserId(),
            id,
            request ?? new StartImpersonationRequest(null),
            RequestContext.ClientIp(Request),
            cancellationToken);

    [HttpGet("impersonation/sessions")]
    public Task<IReadOnlyList<ImpersonationSessionDto>> ListSessions(
        [FromQuery] int take,
        [FromServices] ImpersonationService impersonation,
        CancellationToken cancellationToken) =>
        impersonation.ListAsync(take <= 0 ? 100 : take, cancellationToken);

    [HttpGet("impersonation/sessions/{id:guid}/entries")]
    public Task<IReadOnlyList<ImpersonationEntryDto>> ListEntries(
        Guid id,
        [FromServices] ImpersonationService impersonation,
        CancellationToken cancellationToken) =>
        impersonation.ListEntriesAsync(id, cancellationToken);
}
