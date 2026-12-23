using Flexis.Application.Common;
using Flexis.Application.Users;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

public sealed class GroupAccessResolver
{
    private readonly IUserRepository _users;
    private readonly IGroupRepository _groups;
    private readonly IImpersonationRepository _impersonations;

    public GroupAccessResolver(
        IUserRepository users,
        IGroupRepository groups,
        IImpersonationRepository impersonations)
    {
        _users = users;
        _groups = groups;
        _impersonations = impersonations;
    }

    /// <param name="requestedGroupId">The group the browser tab works in (header), if any.</param>
    /// <param name="strict">
    /// True for group data endpoints: a requested group the caller may not use is a 403. False for account endpoints
    /// (e.g. /api/auth/me): the default group is used instead, so the app can recover.
    /// </param>
    public async Task<GroupAccess> ResolveAsync(
        Guid userId,
        Guid? requestedGroupId,
        Guid? impersonationSessionId,
        bool strict,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            throw new AuthenticationFailedException("Session is no longer valid.");
        }

        ImpersonationSession? session = null;
        if (impersonationSessionId is { } sessionId)
        {
            session = await _impersonations.GetSessionAsync(sessionId, cancellationToken);
            if (session is null || session.TargetUserId != userId || !session.IsActive(DateTimeOffset.UtcNow))
            {
                throw new AuthenticationFailedException("The impersonation session has ended.");
            }
        }

        var memberships = await _groups.ListMembershipsForUserAsync(userId, cancellationToken);
        GroupMembership? chosen = null;
        if (requestedGroupId is { } requested)
        {
            chosen = memberships.FirstOrDefault(item => item.GroupId == requested);
            if (chosen is null)
            {
                if (user.IsSuperAdmin && await _groups.GetAsync(requested, cancellationToken) is { } anyGroup)
                {
                    // A Super Admin may work in any group, with full access, without being a member.
                    return new GroupAccess(userId, true, anyGroup, null, GroupPermissions.All(AccessLevel.Edit), session);
                }

                if (strict)
                {
                    throw new ForbiddenException("You are not a member of this group.");
                }
            }
        }

        chosen ??= memberships.FirstOrDefault(item => item.GroupId == user.LastGroupId)
            ?? memberships.OrderBy(item => item.CreatedAt).FirstOrDefault();
        if (chosen is null)
        {
            return new GroupAccess(
                userId, user.IsSuperAdmin, null, null, GroupPermissions.All(AccessLevel.Hidden), session);
        }

        var group = await _groups.GetAsync(chosen.GroupId, cancellationToken)
            ?? throw new ForbiddenException("This group no longer exists.");
        var customRole = chosen.CustomRoleId is { } roleId
            ? await _groups.GetRoleAsync(chosen.GroupId, roleId, cancellationToken)
            : null;
        var effective = user.IsSuperAdmin
            ? EffectivePermissions.All(AccessLevel.Edit)
            : chosen.Resolve(customRole?.Definition());
        return new GroupAccess(
            userId, user.IsSuperAdmin, group, chosen.Role, effective.Areas, session, effective.Tabs, customRole);
    }

    /// <summary>Groups where the user has at least <paramref name="level"/> on <paramref name="area"/> (desktop events).</summary>
    public async Task<IReadOnlyList<Guid>> ListGroupsWithAsync(
        Guid userId,
        PermissionArea area,
        AccessLevel level,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(userId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return [];
        }

        var memberships = await _groups.ListMembershipsForUserAsync(userId, cancellationToken);
        var roleIds = memberships.Where(item => item.CustomRoleId is not null).Select(item => item.CustomRoleId!.Value).ToArray();
        var roles = roleIds.Length == 0
            ? new Dictionary<Guid, GroupCustomRole>()
            : (await _groups.ListRolesByIdsAsync(roleIds, cancellationToken)).ToDictionary(role => role.Id);
        return memberships
            .Where(item => user.IsSuperAdmin
                || item.Resolve(item.CustomRoleId is { } id && roles.TryGetValue(id, out var role) ? role.Definition() : null)
                    .Area(area) >= level)
            .Select(item => item.GroupId)
            .ToList();
    }
}
