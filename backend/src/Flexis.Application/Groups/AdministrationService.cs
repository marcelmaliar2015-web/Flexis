using Flexis.Application.Common;
using Flexis.Application.Users;
using Flexis.Domain.Groups;
using Flexis.Domain.Users;

namespace Flexis.Application.Groups;

/// <summary>Super Admin: every group and every user (ADR 061).</summary>
public sealed class AdministrationService
{
    private readonly IGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly IUserPasswordHasher _passwordHasher;
    private readonly GroupMembersService _members;

    public AdministrationService(
        IGroupRepository groups,
        IUserRepository users,
        IUserPasswordHasher passwordHasher,
        GroupMembersService members)
    {
        _groups = groups;
        _users = users;
        _passwordHasher = passwordHasher;
        _members = members;
    }

    // ---- Groups ---------------------------------------------------------------------------------------------------

    public async Task<IReadOnlyList<AdminGroupDto>> ListGroupsAsync(CancellationToken cancellationToken)
    {
        var groups = await _groups.ListAsync(cancellationToken);
        var counts = (await _groups.ListAllMembershipsAsync(cancellationToken))
            .GroupBy(item => item.GroupId)
            .ToDictionary(item => item.Key, item => item.Count());
        return groups
            .OrderByDescending(group => group.IsFlexis)
            .ThenBy(group => group.Name, StringComparer.OrdinalIgnoreCase)
            .Select(group => ToDto(group, counts.GetValueOrDefault(group.Id)))
            .ToList();
    }

    public async Task<AdminGroupDto> CreateGroupAsync(CreateGroupRequest request, CancellationToken cancellationToken)
    {
        var name = GroupRules.NormalizeName(request.Name);
        var timeZoneId = UserRules.NormalizeTimeZoneId(request.TimeZoneId);
        var slug = await UniqueSlugAsync(GroupRules.Slugify(name), null, cancellationToken);
        var group = Group.Create(name, slug, timeZoneId);
        await _groups.AddAsync(group, cancellationToken);
        await _groups.SaveChangesAsync(cancellationToken);
        return ToDto(group, 0);
    }

    public async Task<AdminGroupDto> UpdateGroupAsync(
        Guid id,
        UpdateGroupSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var settings = await _members.UpdateSettingsAsync(id, request, cancellationToken);
        var count = (await _groups.ListMembershipsForGroupAsync(id, cancellationToken)).Count;
        var group = await _groups.GetAsync(settings.Id, cancellationToken)
            ?? throw new NotFoundException("Group was not found.");
        return ToDto(group, count);
    }

    /// <summary>Only a group without any work data can be deleted; its memberships go with it.</summary>
    public async Task DeleteGroupAsync(Guid id, CancellationToken cancellationToken)
    {
        var group = await _groups.GetAsync(id, cancellationToken)
            ?? throw new NotFoundException("Group was not found.");
        if (group.IsFlexis)
        {
            throw new DomainRuleException("The Flexis group cannot be deleted.");
        }

        if (await _groups.HasDataAsync(id, cancellationToken))
        {
            throw new DomainRuleException(
                "This group still has data (sheets, connections, mail, keys or history). Only an empty group can be deleted.");
        }

        foreach (var membership in await _groups.ListMembershipsForGroupAsync(id, cancellationToken))
        {
            var user = await _users.GetByIdAsync(membership.UserId, cancellationToken);
            if (user?.LastGroupId == id)
            {
                user.SetLastGroup(null);
            }

            _groups.RemoveMembership(membership);
        }

        _groups.Remove(group);
        await _groups.SaveChangesAsync(cancellationToken);
    }

    // ---- Users ----------------------------------------------------------------------------------------------------

    public async Task<IReadOnlyList<AdminUserDto>> ListUsersAsync(CancellationToken cancellationToken)
    {
        var users = await _users.ListAsync(cancellationToken);
        var groups = (await _groups.ListAsync(cancellationToken)).ToDictionary(group => group.Id);
        var all = await _groups.ListAllMembershipsAsync(cancellationToken);
        var roleNames = await RoleNamesAsync(all, cancellationToken);
        var memberships = all.ToLookup(item => item.UserId);
        return users
            .Select(user => ToDto(user, memberships[user.Id], groups, roleNames))
            .ToList();
    }

    public async Task<AdminUserDto> CreateUserAsync(AdminCreateUserRequest request, CancellationToken cancellationToken)
    {
        var email = UserRules.NormalizeEmail(request.Email);
        var displayName = UserRules.NormalizeDisplayName(request.DisplayName);
        UserRules.EnsurePassword(request.Password);
        if (await _users.GetByEmailAsync(email, cancellationToken) is not null)
        {
            throw new ConflictException("A user with that email already exists.");
        }

        if (request.GroupId is { } groupId && await _groups.GetAsync(groupId, cancellationToken) is null)
        {
            throw new NotFoundException("Group was not found.");
        }

        var user = User.Create(email, displayName, _passwordHasher.Hash(request.Password));
        await _users.AddAsync(user, cancellationToken);
        await _users.SaveChangesAsync(cancellationToken);
        if (request.GroupId is { } target)
        {
            await _members.AddAsync(target, user, request.Role ?? GroupRole.User, cancellationToken);
        }

        if (request.IsSuperAdmin)
        {
            await PromoteAsync(user, cancellationToken);
        }

        return await GetUserAsync(user.Id, cancellationToken);
    }

    public async Task<AdminUserDto> UpdateUserAsync(
        Guid actingUserId,
        Guid id,
        AdminUpdateUserRequest request,
        CancellationToken cancellationToken)
    {
        var displayName = UserRules.NormalizeDisplayName(request.DisplayName);
        var user = await _users.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("User was not found.");

        var losingSuperAdmin = user.IsSuperAdmin && user.IsActive && (!request.IsSuperAdmin || !request.IsActive);
        if (losingSuperAdmin)
        {
            if (id == actingUserId)
            {
                throw new DomainRuleException("You cannot remove your own Super Admin role or deactivate yourself.");
            }

            if (await _users.CountActiveSuperAdminsAsync(cancellationToken) <= 1)
            {
                throw new DomainRuleException("The last active Super Admin cannot be demoted or deactivated.");
            }
        }

        user.SetDisplayName(displayName);
        user.SetActive(request.IsActive);
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            UserRules.EnsurePassword(request.Password);
            user.SetPasswordHash(_passwordHasher.Hash(request.Password));
        }

        if (request.IsSuperAdmin && !user.IsSuperAdmin)
        {
            await PromoteAsync(user, cancellationToken);
        }
        else if (!request.IsSuperAdmin && user.IsSuperAdmin)
        {
            // Stays an Admin member of Flexis; the group's own admins can change that afterwards.
            user.SetSuperAdmin(false);
        }

        await _users.SaveChangesAsync(cancellationToken);
        return await GetUserAsync(id, cancellationToken);
    }

    public async Task DeleteUserAsync(Guid actingUserId, Guid id, CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("User was not found.");
        if (id == actingUserId)
        {
            throw new DomainRuleException("You cannot delete your own account.");
        }

        if (user.IsSuperAdmin && user.IsActive && await _users.CountActiveSuperAdminsAsync(cancellationToken) <= 1)
        {
            throw new DomainRuleException("The last active Super Admin cannot be deleted.");
        }

        foreach (var membership in await _groups.ListMembershipsForUserAsync(id, cancellationToken))
        {
            if (membership.Role == GroupRole.Admin)
            {
                var otherAdmins = (await _groups.ListMembershipsForGroupAsync(membership.GroupId, cancellationToken))
                    .Count(item => item.Role == GroupRole.Admin && item.UserId != id);
                if (otherAdmins == 0)
                {
                    var group = await _groups.GetAsync(membership.GroupId, cancellationToken);
                    throw new DomainRuleException(
                        $"{user.DisplayName} is the only Admin of {group?.Name ?? "a group"}. Make another member Admin first.");
                }
            }
        }

        // Work data belongs to groups, so nothing but the account, its memberships, devices and bell state goes.
        _users.Remove(user);
        await _users.SaveChangesAsync(cancellationToken);
    }

    public async Task<AdminUserDto> SetMembershipAsync(
        Guid userId,
        Guid groupId,
        AdminSetMembershipRequest request,
        CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(userId, cancellationToken)
            ?? throw new NotFoundException("User was not found.");
        var existing = await _groups.GetMembershipAsync(groupId, userId, cancellationToken);
        if (existing is null)
        {
            if (await _groups.GetAsync(groupId, cancellationToken) is null)
            {
                throw new NotFoundException("Group was not found.");
            }

            await _members.AddAsync(groupId, user, request.Role, cancellationToken);
        }
        else
        {
            await _members.UpdateAsync(
                groupId,
                userId,
                new UpdateMemberRequest(request.Role, existing.Overrides(), existing.CustomRoleId, existing.OverrideSet().Tabs),
                cancellationToken);
        }

        return await GetUserAsync(userId, cancellationToken);
    }

    public async Task<AdminUserDto> RemoveMembershipAsync(Guid userId, Guid groupId, CancellationToken cancellationToken)
    {
        await _members.RemoveAsync(groupId, userId, cancellationToken);
        return await GetUserAsync(userId, cancellationToken);
    }

    private async Task PromoteAsync(User user, CancellationToken cancellationToken)
    {
        var flexis = await _groups.GetBySlugAsync(Group.FlexisSlug, cancellationToken)
            ?? throw new DomainRuleException("The Flexis group does not exist.");
        var membership = await _groups.GetMembershipAsync(flexis.Id, user.Id, cancellationToken);
        if (membership is null)
        {
            await _groups.AddMembershipAsync(GroupMembership.Create(flexis.Id, user.Id, GroupRole.Admin), cancellationToken);
        }
        else
        {
            membership.ChangeRole(GroupRole.Admin);
            membership.SetOverrides(PermissionSet.Empty, null);
        }

        user.SetSuperAdmin(true);
        await _groups.SaveChangesAsync(cancellationToken);
    }

    private async Task<AdminUserDto> GetUserAsync(Guid id, CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(id, cancellationToken)
            ?? throw new NotFoundException("User was not found.");
        var groups = (await _groups.ListAsync(cancellationToken)).ToDictionary(group => group.Id);
        var memberships = await _groups.ListMembershipsForUserAsync(id, cancellationToken);
        return ToDto(user, memberships, groups, await RoleNamesAsync(memberships, cancellationToken));
    }

    private async Task<string> UniqueSlugAsync(string slug, Guid? exceptId, CancellationToken cancellationToken)
    {
        var candidate = slug;
        for (var suffix = 2; ; suffix++)
        {
            var existing = await _groups.GetBySlugAsync(candidate, cancellationToken);
            if (existing is null || existing.Id == exceptId)
            {
                return candidate;
            }

            candidate = $"{slug}-{suffix}";
        }
    }

    private static AdminGroupDto ToDto(Group group, int members) =>
        new(group.Id, group.Name, group.Slug, group.TimeZoneId, group.IsFlexis, members, group.CreatedAt);

    /// <summary>Names of the custom roles these memberships use (ADR 066).</summary>
    private async Task<IReadOnlyDictionary<Guid, string>> RoleNamesAsync(
        IReadOnlyCollection<GroupMembership> memberships,
        CancellationToken cancellationToken)
    {
        var ids = memberships.Where(item => item.CustomRoleId is not null).Select(item => item.CustomRoleId!.Value).Distinct().ToArray();
        return ids.Length == 0
            ? new Dictionary<Guid, string>()
            : (await _groups.ListRolesByIdsAsync(ids, cancellationToken)).ToDictionary(role => role.Id, role => role.Name);
    }

    private static AdminUserDto ToDto(
        User user,
        IEnumerable<GroupMembership> memberships,
        IReadOnlyDictionary<Guid, Group> groups,
        IReadOnlyDictionary<Guid, string> roleNames) => new(
        user.Id,
        user.Email,
        user.DisplayName,
        user.IsActive,
        user.IsSuperAdmin,
        user.CreatedAt,
        memberships
            .Where(item => groups.ContainsKey(item.GroupId))
            .Select(item => new AdminMembershipDto(
                item.GroupId,
                groups[item.GroupId].Name,
                item.Role,
                item.CustomRoleId is { } roleId ? roleNames.GetValueOrDefault(roleId, "Custom role") : item.Role.ToString()))
            .OrderBy(item => item.GroupName, StringComparer.OrdinalIgnoreCase)
            .ToList());
}
