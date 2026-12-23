using Flexis.Application.Common;
using Flexis.Application.Groups;
using Flexis.Application.Users;
using Flexis.Domain.Groups;

namespace Flexis.Application.Auth;

public sealed class AuthService
{
    private readonly IUserRepository _users;
    private readonly IUserPasswordHasher _passwordHasher;
    private readonly IAccessTokenIssuer _accessTokenIssuer;
    private readonly IGroupRepository _groups;

    public AuthService(
        IUserRepository users,
        IUserPasswordHasher passwordHasher,
        IAccessTokenIssuer accessTokenIssuer,
        IGroupRepository groups)
    {
        _users = users;
        _passwordHasher = passwordHasher;
        _accessTokenIssuer = accessTokenIssuer;
        _groups = groups;
    }

    public async Task<SignInResultDto> SignInAsync(
        SignInRequest request,
        CancellationToken cancellationToken)
    {
        var email = UserRules.NormalizeEmail(request.Email);
        var user = await _users.GetByEmailAsync(email, cancellationToken);
        if (user is null
            || !user.IsActive
            || !_passwordHasher.Verify(user.PasswordHash, request.Password))
        {
            throw new AuthenticationFailedException("Email or password is incorrect.");
        }

        return new SignInResultDto(_accessTokenIssuer.Issue(user), UserMapper.ToDto(user));
    }

    /// <summary>The signed-in user, their groups, the active group with effective permissions, and impersonation.</summary>
    public async Task<SessionDto> GetSessionAsync(GroupAccess access, CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(access.UserId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            throw new AuthenticationFailedException("Session is no longer valid.");
        }

        var memberships = await _groups.ListMembershipsForUserAsync(user.Id, cancellationToken);
        var groups = (await _groups.ListAsync(cancellationToken)).ToDictionary(group => group.Id);
        var roleIds = memberships.Where(item => item.CustomRoleId is not null).Select(item => item.CustomRoleId!.Value).ToArray();
        var roleNames = roleIds.Length == 0
            ? new Dictionary<Guid, string>()
            : (await _groups.ListRolesByIdsAsync(roleIds, cancellationToken)).ToDictionary(role => role.Id, role => role.Name);
        var summaries = memberships
            .Where(item => groups.ContainsKey(item.GroupId))
            .Select(item => new GroupSummaryDto(
                item.GroupId,
                groups[item.GroupId].Name,
                groups[item.GroupId].Slug,
                item.Role,
                true,
                item.CustomRoleId is { } roleId ? roleNames.GetValueOrDefault(roleId, "Custom role") : item.Role.ToString()))
            .ToList();
        if (access.IsSuperAdmin)
        {
            summaries.AddRange(groups.Values
                .Where(group => memberships.All(item => item.GroupId != group.Id))
                .Select(group => new GroupSummaryDto(group.Id, group.Name, group.Slug, null, false)));
        }

        var ordered = summaries
            .OrderByDescending(item => item.IsMember)
            .ThenBy(item => item.Name, StringComparer.OrdinalIgnoreCase)
            .ToList();

        ActiveGroupDto? active = access.Group is { } group
            ? new ActiveGroupDto(
                group.Id,
                group.Name,
                group.Slug,
                group.TimeZoneId,
                access.Role,
                access.IsGroupAdmin,
                access.Permissions,
                // Every catalog tab, so the web app never has to guess (a tab follows its area when not listed).
                PermissionTabs.All.ToDictionary(tab => tab.Id, tab => access.TabLevel(tab.Area, tab.Key)),
                access.CustomRole?.Id,
                access.RoleName)
            : null;

        ImpersonationInfoDto? impersonation = null;
        if (access.Impersonation is { } session)
        {
            var admin = await _users.GetByIdAsync(session.SuperAdminId, cancellationToken);
            impersonation = new ImpersonationInfoDto(
                session.Id,
                session.SuperAdminId,
                admin?.DisplayName ?? "Super Admin",
                session.StartedAt,
                session.ExpiresAt);
        }

        return new SessionDto(UserMapper.ToDto(user), access.IsSuperAdmin, ordered, active, impersonation);
    }

    /// <summary>Remembers the group a user switched to, used when a request names none.</summary>
    public async Task SwitchGroupAsync(GroupAccess access, CancellationToken cancellationToken)
    {
        var user = await _users.GetByIdAsync(access.UserId, cancellationToken)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        if (access.Group is { } group
            && (await _groups.GetMembershipAsync(group.Id, user.Id, cancellationToken)) is not null)
        {
            user.SetLastGroup(group.Id);
            await _users.SaveChangesAsync(cancellationToken);
        }
    }
}
