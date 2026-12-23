using Flexis.Application.Users;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

public sealed record GroupSummaryDto(Guid Id, string Name, string Slug, GroupRole? Role, bool IsMember, string? RoleName = null);

public sealed record ActiveGroupDto(
    Guid Id,
    string Name,
    string Slug,
    string TimeZoneId,
    GroupRole? Role,
    bool IsGroupAdmin,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Permissions,
    IReadOnlyDictionary<string, AccessLevel> TabPermissions,
    Guid? CustomRoleId,
    string? RoleName);

public sealed record ImpersonationInfoDto(
    Guid SessionId,
    Guid ImpersonatorId,
    string ImpersonatorName,
    DateTimeOffset StartedAt,
    DateTimeOffset ExpiresAt);

/// <summary>Everything the web app needs to render for the signed-in user (GET /api/auth/me).</summary>
public sealed record SessionDto(
    UserDto User,
    bool IsSuperAdmin,
    IReadOnlyList<GroupSummaryDto> Groups,
    ActiveGroupDto? ActiveGroup,
    ImpersonationInfoDto? Impersonation);

public sealed record MemberDto(
    Guid UserId,
    string Email,
    string DisplayName,
    bool IsActive,
    bool IsSuperAdmin,
    GroupRole Role,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Overrides,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Effective,
    DateTimeOffset JoinedAt,
    Guid? CustomRoleId,
    string RoleName,
    IReadOnlyDictionary<string, AccessLevel> TabOverrides,
    IReadOnlyDictionary<string, AccessLevel> EffectiveTabs);

/// <summary><see cref="CustomRoleId"/> is required when <see cref="Role"/> is Custom (ADR 066).</summary>
public sealed record AddMemberRequest(string Email, GroupRole Role, Guid? CustomRoleId = null);

public sealed record CreateMemberRequest(string Email, string DisplayName, string Password, GroupRole Role, Guid? CustomRoleId = null);

/// <summary>
/// Role plus per-member overrides. Areas: Hidden/View/Edit. Tabs ("JobApplication.financial"): a cap, where Edit means
/// "same as page"; a tab left out follows the role.
/// </summary>
public sealed record UpdateMemberRequest(
    GroupRole Role,
    IReadOnlyDictionary<PermissionArea, AccessLevel>? Overrides,
    Guid? CustomRoleId = null,
    IReadOnlyDictionary<string, AccessLevel>? TabOverrides = null);

// ---- Roles and the permission catalog (ADR 066) ------------------------------------------------------------------

public sealed record PermissionTabDto(string Id, string Key, string Label, string Description);

public sealed record PermissionAreaDto(PermissionArea Area, string Label, IReadOnlyList<PermissionTabDto> Tabs);

public sealed record PermissionCatalogDto(IReadOnlyList<PermissionAreaDto> Areas);

/// <summary>A built-in role (<see cref="Id"/> null, read-only) or one of the group's custom roles.</summary>
public sealed record GroupRoleDto(
    Guid? Id,
    GroupRole Role,
    string Name,
    string Description,
    bool IsBuiltIn,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Areas,
    IReadOnlyDictionary<string, AccessLevel> Tabs,
    int MemberCount,
    DateTimeOffset? CreatedAt,
    DateTimeOffset? UpdatedAt);

public sealed record SaveGroupRoleRequest(
    string Name,
    string? Description,
    IReadOnlyDictionary<PermissionArea, AccessLevel>? Areas,
    IReadOnlyDictionary<string, AccessLevel>? Tabs);

public sealed record GroupSettingsDto(Guid Id, string Name, string Slug, string TimeZoneId, bool IsFlexis);

public sealed record UpdateGroupSettingsRequest(string Name, string? TimeZoneId);

public sealed record SwitchGroupRequest(Guid GroupId);

// ---- Super Admin --------------------------------------------------------------------------------------------------

public sealed record AdminGroupDto(
    Guid Id,
    string Name,
    string Slug,
    string TimeZoneId,
    bool IsFlexis,
    int MemberCount,
    DateTimeOffset CreatedAt);

public sealed record CreateGroupRequest(string Name, string? TimeZoneId);

public sealed record AdminMembershipDto(Guid GroupId, string GroupName, GroupRole Role, string? RoleName = null);

public sealed record AdminUserDto(
    Guid Id,
    string Email,
    string DisplayName,
    bool IsActive,
    bool IsSuperAdmin,
    DateTimeOffset CreatedAt,
    IReadOnlyList<AdminMembershipDto> Memberships);

public sealed record AdminCreateUserRequest(
    string Email,
    string DisplayName,
    string Password,
    bool IsSuperAdmin,
    Guid? GroupId,
    GroupRole? Role);

public sealed record AdminUpdateUserRequest(
    string DisplayName,
    bool IsActive,
    bool IsSuperAdmin,
    string? Password);

public sealed record AdminSetMembershipRequest(GroupRole Role);

public sealed record StartImpersonationRequest(Guid? GroupId);

public sealed record ImpersonationStartDto(string AccessToken, Guid SessionId, DateTimeOffset ExpiresAt, Guid? GroupId);

public sealed record ImpersonationSessionDto(
    Guid Id,
    Guid SuperAdminId,
    string SuperAdminName,
    Guid TargetUserId,
    string TargetName,
    Guid? GroupId,
    string GroupName,
    DateTimeOffset StartedAt,
    DateTimeOffset ExpiresAt,
    DateTimeOffset? EndedAt,
    string Status,
    string Ip,
    int RequestCount);

public sealed record ImpersonationEntryDto(string Method, string Path, int StatusCode, DateTimeOffset At);
