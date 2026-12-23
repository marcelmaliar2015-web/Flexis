using Flexis.Application.Common;
using Flexis.Application.Users;
using Flexis.Domain.Groups;
using Flexis.Domain.Users;

namespace Flexis.Application.Groups;

/// <summary>
/// Members of one group (ADR 061): used by the group's Admins for their active group and by Super Admins for any
/// group. Callers check who may act; this enforces the invariants (every group keeps an Admin, a Super Admin stays an
/// Admin of Flexis).
/// </summary>
public sealed class GroupMembersService
{
    private readonly IGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly IUserPasswordHasher _passwordHasher;

    public GroupMembersService(IGroupRepository groups, IUserRepository users, IUserPasswordHasher passwordHasher)
    {
        _groups = groups;
        _users = users;
        _passwordHasher = passwordHasher;
    }

    public async Task<IReadOnlyList<MemberDto>> ListAsync(Guid groupId, CancellationToken cancellationToken)
    {
        await RequireGroupAsync(groupId, cancellationToken);
        var memberships = await _groups.ListMembershipsForGroupAsync(groupId, cancellationToken);
        var users = (await _users.ListByIdsAsync(memberships.Select(item => item.UserId).ToArray(), cancellationToken))
            .ToDictionary(user => user.Id);
        var roles = (await _groups.ListRolesAsync(groupId, cancellationToken)).ToDictionary(role => role.Id);
        return memberships
            .Where(item => users.ContainsKey(item.UserId))
            .Select(item => ToDto(item, users[item.UserId], item.CustomRoleId is { } id ? roles.GetValueOrDefault(id) : null))
            .OrderBy(item => item.Role)
            .ThenBy(item => item.DisplayName, StringComparer.OrdinalIgnoreCase)
            .ToList();
    }

    public async Task<MemberDto> AddExistingAsync(Guid groupId, AddMemberRequest request, CancellationToken cancellationToken)
    {
        GroupRules.EnsureRole(request.Role, request.CustomRoleId);
        await RequireGroupAsync(groupId, cancellationToken);
        var email = UserRules.NormalizeEmail(request.Email);
        var user = await _users.GetByEmailAsync(email, cancellationToken)
            ?? throw new NotFoundException("No user has that email. Create a new user instead.");
        return await AddAsync(groupId, user, request.Role, cancellationToken, request.CustomRoleId);
    }

    public async Task<MemberDto> CreateAsync(Guid groupId, CreateMemberRequest request, CancellationToken cancellationToken)
    {
        GroupRules.EnsureRole(request.Role, request.CustomRoleId);
        await RequireGroupAsync(groupId, cancellationToken);
        var customRole = await RequireRoleAsync(groupId, request.Role, request.CustomRoleId, cancellationToken);
        var email = UserRules.NormalizeEmail(request.Email);
        var displayName = UserRules.NormalizeDisplayName(request.DisplayName);
        UserRules.EnsurePassword(request.Password);
        if (await _users.GetByEmailAsync(email, cancellationToken) is not null)
        {
            throw new ConflictException("A user with that email already exists. Add them as an existing user instead.");
        }

        var user = User.Create(email, displayName, _passwordHasher.Hash(request.Password));
        await _users.AddAsync(user, cancellationToken);
        return await AddAsync(groupId, user, request.Role, cancellationToken, customRole?.Id);
    }

    /// <summary>Adds (or, for an existing member, keeps) a membership. Used by the Super Admin pages too.</summary>
    public async Task<MemberDto> AddAsync(
        Guid groupId,
        User user,
        GroupRole role,
        CancellationToken cancellationToken,
        Guid? customRoleId = null)
    {
        GroupRules.EnsureRole(role, customRoleId);
        var customRole = await RequireRoleAsync(groupId, role, customRoleId, cancellationToken);
        if (await _groups.GetMembershipAsync(groupId, user.Id, cancellationToken) is not null)
        {
            throw new ConflictException($"{user.DisplayName} is already a member of this group.");
        }

        var membership = GroupMembership.Create(groupId, user.Id, role, customRole?.Id);
        await _groups.AddMembershipAsync(membership, cancellationToken);
        user.SetLastGroup(user.LastGroupId ?? groupId);
        await _groups.SaveChangesAsync(cancellationToken);
        return ToDto(membership, user, customRole);
    }

    public async Task<MemberDto> UpdateAsync(
        Guid groupId,
        Guid userId,
        UpdateMemberRequest request,
        CancellationToken cancellationToken)
    {
        GroupRules.EnsureRole(request.Role, request.CustomRoleId);
        var group = await RequireGroupAsync(groupId, cancellationToken);
        var customRole = await RequireRoleAsync(groupId, request.Role, request.CustomRoleId, cancellationToken);
        var membership = await _groups.GetMembershipAsync(groupId, userId, cancellationToken)
            ?? throw new NotFoundException("This user is not a member of the group.");
        var user = await _users.GetByIdAsync(userId, cancellationToken)
            ?? throw new NotFoundException("User was not found.");

        if (membership.Role == GroupRole.Admin && request.Role != GroupRole.Admin)
        {
            EnsureNotSuperAdminOfFlexis(group, user, "A Super Admin always stays an Admin of Flexis.");
            await EnsureAnotherAdminAsync(groupId, userId, cancellationToken);
        }

        // Tab overrides left out of the request are kept (older clients only send areas).
        var overrides = GroupRules.CleanPermissions(
            request.Overrides,
            request.TabOverrides ?? membership.OverrideSet().Tabs);
        membership.ChangeRole(request.Role, customRole?.Id);
        membership.SetOverrides(overrides, customRole?.Definition());
        await _groups.SaveChangesAsync(cancellationToken);
        return ToDto(membership, user, customRole);
    }

    public async Task RemoveAsync(Guid groupId, Guid userId, CancellationToken cancellationToken)
    {
        var group = await RequireGroupAsync(groupId, cancellationToken);
        var membership = await _groups.GetMembershipAsync(groupId, userId, cancellationToken)
            ?? throw new NotFoundException("This user is not a member of the group.");
        var user = await _users.GetByIdAsync(userId, cancellationToken);
        if (user is not null)
        {
            EnsureNotSuperAdminOfFlexis(group, user, "A Super Admin cannot leave Flexis. Remove the Super Admin role first.");
        }

        if (membership.Role == GroupRole.Admin)
        {
            await EnsureAnotherAdminAsync(groupId, userId, cancellationToken);
        }

        _groups.RemoveMembership(membership);
        if (user is not null && user.LastGroupId == groupId)
        {
            user.SetLastGroup(null);
        }

        await _groups.SaveChangesAsync(cancellationToken);
    }

    public async Task<bool> IsMemberAsync(Guid groupId, Guid userId, CancellationToken cancellationToken) =>
        await _groups.GetMembershipAsync(groupId, userId, cancellationToken) is not null;

    public async Task<GroupSettingsDto> GetSettingsAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var group = await RequireGroupAsync(groupId, cancellationToken);
        return ToSettings(group);
    }

    public async Task<GroupSettingsDto> UpdateSettingsAsync(
        Guid groupId,
        UpdateGroupSettingsRequest request,
        CancellationToken cancellationToken)
    {
        var group = await RequireGroupAsync(groupId, cancellationToken);
        var name = GroupRules.NormalizeName(request.Name);
        group.Rename(name, group.Slug);
        if (request.TimeZoneId is not null)
        {
            group.SetTimeZoneId(UserRules.NormalizeTimeZoneId(request.TimeZoneId));
        }

        await _groups.SaveChangesAsync(cancellationToken);
        return ToSettings(group);
    }

    private static GroupSettingsDto ToSettings(Group group) =>
        new(group.Id, group.Name, group.Slug, group.TimeZoneId, group.IsFlexis);

    private async Task<Group> RequireGroupAsync(Guid groupId, CancellationToken cancellationToken) =>
        await _groups.GetAsync(groupId, cancellationToken) ?? throw new NotFoundException("Group was not found.");

    /// <summary>The custom role when <paramref name="role"/> is Custom; it must belong to the group.</summary>
    private async Task<GroupCustomRole?> RequireRoleAsync(
        Guid groupId,
        GroupRole role,
        Guid? customRoleId,
        CancellationToken cancellationToken)
    {
        if (role != GroupRole.Custom || customRoleId is not { } id)
        {
            return null;
        }

        return await _groups.GetRoleAsync(groupId, id, cancellationToken)
            ?? throw new NotFoundException("That role no longer exists in this group.");
    }

    private static void EnsureNotSuperAdminOfFlexis(Group group, User user, string message)
    {
        if (group.IsFlexis && user.IsSuperAdmin)
        {
            throw new DomainRuleException(message);
        }
    }

    private async Task EnsureAnotherAdminAsync(Guid groupId, Guid userId, CancellationToken cancellationToken)
    {
        var admins = (await _groups.ListMembershipsForGroupAsync(groupId, cancellationToken))
            .Count(item => item.Role == GroupRole.Admin && item.UserId != userId);
        if (admins == 0)
        {
            throw new DomainRuleException("A group needs at least one Admin. Make another member Admin first.");
        }
    }

    internal static MemberDto ToDto(GroupMembership membership, User user, GroupCustomRole? customRole)
    {
        var overrides = membership.OverrideSet();
        var effective = membership.Resolve(customRole?.Definition());
        return new MemberDto(
            user.Id,
            user.Email,
            user.DisplayName,
            user.IsActive,
            user.IsSuperAdmin,
            membership.Role,
            overrides.Areas,
            effective.Areas,
            membership.CreatedAt,
            membership.CustomRoleId,
            membership.Role == GroupRole.Custom ? customRole?.Name ?? "Custom role" : membership.Role.ToString(),
            overrides.Tabs,
            effective.Tabs);
    }
}
