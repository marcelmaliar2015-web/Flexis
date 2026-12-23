using Flexis.Application.Common;
using Flexis.Domain.Groups;

namespace Flexis.Application.Groups;

/// <summary>
/// Who is calling and in which group (ADR 061): resolved once per request from the JWT subject, the
/// <c>X-Flexis-Group</c> header and the user's memberships.
/// </summary>
public sealed record GroupAccess(
    Guid UserId,
    bool IsSuperAdmin,
    Group? Group,
    GroupRole? Role,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Permissions,
    ImpersonationSession? Impersonation,
    IReadOnlyDictionary<string, AccessLevel>? TabPermissions = null,
    GroupCustomRole? CustomRole = null)
{
    /// <summary>The active group's id; work data is owned by it.</summary>
    public Guid GroupId => Group?.Id
        ?? throw new ForbiddenException("You are not a member of any group yet. Ask an admin to add you to one.");

    public bool IsImpersonating => Impersonation is not null;

    /// <summary>Group Admin of the active group, or a Super Admin.</summary>
    public bool IsGroupAdmin => Group is not null && (IsSuperAdmin || Role == GroupRole.Admin);

    public AccessLevel Level(PermissionArea area) =>
        Permissions.TryGetValue(area, out var level) ? level : AccessLevel.Hidden;

    /// <summary>
    /// Effective level of one tab (ADR 066): never more than the area's. A tab missing from
    /// <see cref="TabPermissions"/> (or from the catalog) follows its area.
    /// </summary>
    public AccessLevel TabLevel(PermissionArea area, string tab)
    {
        var areaLevel = Level(area);
        return TabPermissions is not null && TabPermissions.TryGetValue(PermissionTabs.IdOf(area, tab), out var level)
            ? GroupPermissions.Min(areaLevel, level)
            : areaLevel;
    }

    /// <summary>The role's display name: "Admin", "User", "Viewer" or the custom role's name.</summary>
    public string? RoleName => Role == GroupRole.Custom ? CustomRole?.Name : Role?.ToString();
}

public static class PermissionAreaNames
{
    public static string Display(PermissionArea area) => area switch
    {
        PermissionArea.JobApplication => "Job Application",
        PermissionArea.MailCheck => "Mail Check",
        PermissionArea.Statistics => "Statistics",
        PermissionArea.Automation => "Automation",
        PermissionArea.Usage => "Usage",
        PermissionArea.Logs => "Logs",
        PermissionArea.Integrations => "Integrations",
        _ => area.ToString()
    };

    /// <summary>"Job Application › Interviews".</summary>
    public static string Display(PermissionArea area, string? tab) =>
        tab is not null && PermissionTabs.Find(area, tab) is { } found
            ? $"{Display(area)} › {found.Label}"
            : Display(area);
}
