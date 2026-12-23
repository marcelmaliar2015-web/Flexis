using Flexis.Application.Common;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

/// <summary>
/// Built-in and custom roles of one group, and the permission catalog (ADR 066). Callers check who may act (group
/// Admins for changes); this enforces the invariants: unique names per group, valid permissions, no deleting a role
/// that is still in use unless its members are moved.
/// </summary>
public sealed class GroupRolesService
{
    private readonly IGroupRepository _groups;

    public GroupRolesService(IGroupRepository groups)
    {
        _groups = groups;
    }

    public static PermissionCatalogDto Catalog() => new(
        GroupPermissions.Areas
            .Select(area => new PermissionAreaDto(
                area,
                PermissionAreaNames.Display(area),
                PermissionTabs.For(area).Select(tab => new PermissionTabDto(tab.Id, tab.Key, tab.Label, tab.Description)).ToList()))
            .ToList());

    public async Task<IReadOnlyList<GroupRoleDto>> ListAsync(Guid groupId, CancellationToken cancellationToken)
    {
        await RequireGroupAsync(groupId, cancellationToken);
        var memberships = await _groups.ListMembershipsForGroupAsync(groupId, cancellationToken);
        var roles = await _groups.ListRolesAsync(groupId, cancellationToken);

        var builtIn = GroupRoles.BuiltIn.Select(role =>
        {
            var permissions = GroupPermissions.Base(role, null);
            return new GroupRoleDto(
                null,
                role,
                role.ToString(),
                GroupRoles.Description(role),
                true,
                permissions.Areas,
                permissions.Tabs,
                memberships.Count(item => item.Role == role),
                null,
                null);
        });
        var custom = roles
            .OrderBy(role => role.Name, StringComparer.OrdinalIgnoreCase)
            .Select(role => ToDto(role, memberships.Count(item => item.CustomRoleId == role.Id)));
        return builtIn.Concat(custom).ToList();
    }

    public async Task<GroupRoleDto> CreateAsync(Guid groupId, SaveGroupRoleRequest request, CancellationToken cancellationToken)
    {
        await RequireGroupAsync(groupId, cancellationToken);
        var (name, description, permissions) = Clean(request);
        await EnsureUniqueNameAsync(groupId, name, null, cancellationToken);
        var role = GroupCustomRole.Create(groupId, name, description, permissions);
        await _groups.AddRoleAsync(role, cancellationToken);
        await _groups.SaveChangesAsync(cancellationToken);
        return ToDto(role, 0);
    }

    public async Task<GroupRoleDto> UpdateAsync(
        Guid groupId,
        Guid roleId,
        SaveGroupRoleRequest request,
        CancellationToken cancellationToken)
    {
        var role = await RequireRoleAsync(groupId, roleId, cancellationToken);
        var (name, description, permissions) = Clean(request);
        await EnsureUniqueNameAsync(groupId, name, roleId, cancellationToken);
        role.Update(name, description, permissions);
        await _groups.SaveChangesAsync(cancellationToken);
        var members = (await _groups.ListMembershipsForGroupAsync(groupId, cancellationToken))
            .Count(item => item.CustomRoleId == roleId);
        return ToDto(role, members);
    }

    /// <summary>
    /// Deletes a custom role. A role that members still have is refused unless <paramref name="reassignTo"/> names
    /// where they go: "User", "Viewer" or another custom role's id (never Admin: deleting a role must not grant admin).
    /// Moved members keep their overrides that still differ from the new role.
    /// </summary>
    public async Task DeleteAsync(Guid groupId, Guid roleId, string? reassignTo, CancellationToken cancellationToken)
    {
        var role = await RequireRoleAsync(groupId, roleId, cancellationToken);
        var members = (await _groups.ListMembershipsForGroupAsync(groupId, cancellationToken))
            .Where(item => item.CustomRoleId == roleId)
            .ToList();

        if (members.Count > 0)
        {
            if (string.IsNullOrWhiteSpace(reassignTo))
            {
                throw new ConflictException(
                    $"{members.Count} member{(members.Count == 1 ? " has" : "s have")} the role {role.Name}. "
                    + "Move them to another role first, or choose where to move them when deleting.");
            }

            var (target, targetRole) = await ResolveTargetAsync(groupId, roleId, reassignTo.Trim(), cancellationToken);
            foreach (var membership in members)
            {
                var overrides = membership.OverrideSet();
                membership.ChangeRole(target, targetRole?.Id);
                membership.SetOverrides(overrides, targetRole?.Definition());
            }

            // Members move before the role goes (the foreign key refuses a role still in use).
            await _groups.SaveChangesAsync(cancellationToken);
        }

        _groups.RemoveRole(role);
        await _groups.SaveChangesAsync(cancellationToken);
    }

    private async Task<(GroupRole Role, GroupCustomRole? Custom)> ResolveTargetAsync(
        Guid groupId,
        Guid deletingId,
        string reassignTo,
        CancellationToken cancellationToken)
    {
        if (Guid.TryParse(reassignTo, out var targetId))
        {
            if (targetId == deletingId)
            {
                throw new ValidationFailedException("Choose a different role to move the members to.");
            }

            var target = await _groups.GetRoleAsync(groupId, targetId, cancellationToken)
                ?? throw new NotFoundException("The role to move the members to was not found.");
            return (GroupRole.Custom, target);
        }

        if (Enum.TryParse<GroupRole>(reassignTo, ignoreCase: true, out var builtIn)
            && builtIn is GroupRole.User or GroupRole.Viewer)
        {
            return (builtIn, null);
        }

        throw new ValidationFailedException("Members can be moved to User, Viewer or another custom role.");
    }

    private static (string Name, string Description, PermissionSet Permissions) Clean(SaveGroupRoleRequest request)
    {
        var name = GroupRules.NormalizeRoleName(request.Name);
        var description = GroupRules.NormalizeRoleDescription(request.Description);
        var permissions = GroupRules.CleanPermissions(request.Areas, request.Tabs);
        return (name, description, permissions);
    }

    private async Task EnsureUniqueNameAsync(Guid groupId, string name, Guid? exceptId, CancellationToken cancellationToken)
    {
        var key = GroupCustomRole.KeyOf(name);
        var clash = (await _groups.ListRolesAsync(groupId, cancellationToken))
            .Any(role => role.NameKey == key && role.Id != exceptId);
        if (clash)
        {
            throw new ConflictException($"This group already has a role named {name}.");
        }
    }

    private async Task RequireGroupAsync(Guid groupId, CancellationToken cancellationToken)
    {
        if (await _groups.GetAsync(groupId, cancellationToken) is null)
        {
            throw new NotFoundException("Group was not found.");
        }
    }

    private async Task<GroupCustomRole> RequireRoleAsync(Guid groupId, Guid roleId, CancellationToken cancellationToken) =>
        await _groups.GetRoleAsync(groupId, roleId, cancellationToken)
        ?? throw new NotFoundException("Role was not found.");

    private static GroupRoleDto ToDto(GroupCustomRole role, int members)
    {
        var definition = GroupPermissions.Base(GroupRole.Custom, role.Definition());
        return new GroupRoleDto(
            role.Id,
            GroupRole.Custom,
            role.Name,
            role.Description,
            false,
            definition.Areas,
            definition.Tabs,
            members,
            role.CreatedAt,
            role.UpdatedAt);
    }
}
