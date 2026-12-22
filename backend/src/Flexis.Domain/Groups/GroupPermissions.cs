namespace Flexis.Domain.Groups;

/// <summary>Role defaults plus per-member overrides (ADR 061).</summary>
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

    public static IReadOnlyDictionary<PermissionArea, AccessLevel> All(AccessLevel level)
    {
        return Areas.ToDictionary(area => area, _ => level);
    }

    /// <summary>"MailCheck=View;Logs=Hidden". Unknown names or levels are ignored.</summary>
    public static IReadOnlyDictionary<PermissionArea, AccessLevel> ParseOverrides(string? text)
    {
        var result = new Dictionary<PermissionArea, AccessLevel>();
        if (string.IsNullOrWhiteSpace(text))
        {
            return result;
        }

        foreach (var part in text.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var pair = part.Split('=', 2, StringSplitOptions.TrimEntries);
            if (pair.Length == 2
                && Enum.TryParse<PermissionArea>(pair[0], ignoreCase: true, out var area)
                && Enum.IsDefined(area)
                && Enum.TryParse<AccessLevel>(pair[1], ignoreCase: true, out var level)
                && Enum.IsDefined(level))
            {
                result[area] = level;
            }
        }

        return result;
    }

    public static string FormatOverrides(IReadOnlyDictionary<PermissionArea, AccessLevel> overrides)
    {
        return string.Join(
            ';',
            overrides.OrderBy(pair => pair.Key).Select(pair => $"{pair.Key}={pair.Value}"));
    }
}
