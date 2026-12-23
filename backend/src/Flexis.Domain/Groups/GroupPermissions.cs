namespace Flexis.Domain.Groups;

/// <summary>
/// Role defaults plus per-member overrides (ADR 061), extended with tab caps and custom roles (ADR 066):
/// <c>effective area = member override ?? role level</c>,
/// <c>effective tab = min(effective area, member tab override ?? role tab cap ?? Edit)</c>. Group Admins have Edit
/// everywhere.
/// </summary>
public static class GroupPermissions
{
    public static IReadOnlyList<PermissionArea> Areas { get; } = Enum.GetValues<PermissionArea>();

    public static AccessLevel Default(GroupRole role, PermissionArea area)
    {
        return role switch
        {
            GroupRole.Admin => AccessLevel.Edit,
            GroupRole.User => area == PermissionArea.Integrations ? AccessLevel.View : AccessLevel.Edit,
            GroupRole.Viewer => area == PermissionArea.Integrations ? AccessLevel.Hidden : AccessLevel.View,
            _ => AccessLevel.Hidden
        };
    }

    /// <summary>
    /// Effective access per area. Group Admins always have Edit everywhere (overrides are ignored for them, so an
    /// admin can never lock themselves out of managing the group).
    /// </summary>
    public static IReadOnlyDictionary<PermissionArea, AccessLevel> Resolve(
        GroupRole role,
        IReadOnlyDictionary<PermissionArea, AccessLevel> overrides)
    {
        var result = new Dictionary<PermissionArea, AccessLevel>();
        foreach (var area in Areas)
        {
            result[area] = role != GroupRole.Admin && overrides.TryGetValue(area, out var level)
                ? level
                : Default(role, area);
        }

        return result;
    }

    /// <summary>
    /// The role's own levels before any member override: built-in defaults, or a custom role's definition (an area
    /// the definition leaves out is Hidden). Tab caps come only from custom roles.
    /// </summary>
    public static PermissionSet Base(GroupRole role, PermissionSet? customRole)
    {
        if (role == GroupRole.Custom)
        {
            var definition = customRole ?? PermissionSet.Empty;
            return new PermissionSet(
                Areas.ToDictionary(area => area, area => definition.Area(area) ?? AccessLevel.Hidden),
                definition.Tabs.Where(pair => pair.Value != AccessLevel.Edit).ToDictionary(pair => pair.Key, pair => pair.Value));
        }

        return new PermissionSet(
            Areas.ToDictionary(area => area, area => Default(role, area)),
            new Dictionary<string, AccessLevel>());
    }

    /// <summary>Effective access for every area and tab (ADR 066).</summary>
    public static EffectivePermissions Resolve(GroupRole role, PermissionSet? customRole, PermissionSet overrides)
    {
        if (role == GroupRole.Admin)
        {
            return EffectivePermissions.All(AccessLevel.Edit);
        }

        var baseSet = Base(role, customRole);
        var areas = Areas.ToDictionary(
            area => area,
            area => overrides.Area(area) ?? baseSet.Area(area) ?? AccessLevel.Hidden);
        var tabs = PermissionTabs.All.ToDictionary(
            tab => tab.Id,
            tab => Min(areas[tab.Area], overrides.Tab(tab) ?? baseSet.Tab(tab) ?? AccessLevel.Edit));
        return new EffectivePermissions(areas, tabs);
    }

    /// <summary>
    /// Drops overrides that change nothing (equal to the role's own level or cap; a tab override of Edit where the
    /// role has no cap), so a later role change still applies.
    /// </summary>
    public static PermissionSet Normalize(PermissionSet overrides, GroupRole role, PermissionSet? customRole)
    {
        var baseSet = Base(role, customRole);
        var areas = overrides.Areas
            .Where(pair => Enum.IsDefined(pair.Key) && Enum.IsDefined(pair.Value) && baseSet.Area(pair.Key) != pair.Value)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
        var tabs = overrides.Tabs
            .Where(pair => PermissionTabs.FindById(pair.Key) is not null && Enum.IsDefined(pair.Value)
                && (baseSet.Tabs.TryGetValue(pair.Key, out var cap) ? cap : AccessLevel.Edit) != pair.Value)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
        return new PermissionSet(areas, tabs);
    }

    public static AccessLevel Min(AccessLevel left, AccessLevel right) => left < right ? left : right;

    public static IReadOnlyDictionary<PermissionArea, AccessLevel> All(AccessLevel level)
    {
        return Areas.ToDictionary(area => area, _ => level);
    }

    /// <summary>
    /// The area part of an overrides string ("MailCheck=View;Logs=Hidden"). Unknown names or levels are ignored, and
    /// so are tab entries (see <see cref="PermissionSet.Parse"/> for those).
    /// </summary>
    public static IReadOnlyDictionary<PermissionArea, AccessLevel> ParseOverrides(string? text) =>
        PermissionSet.Parse(text).Areas;

    public static string FormatOverrides(IReadOnlyDictionary<PermissionArea, AccessLevel> overrides)
    {
        return string.Join(
            ';',
            overrides.OrderBy(pair => pair.Key).Select(pair => $"{pair.Key}={pair.Value}"));
    }
}
