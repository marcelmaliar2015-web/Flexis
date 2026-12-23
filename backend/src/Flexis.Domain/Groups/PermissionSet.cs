namespace Flexis.Domain.Groups;

/// <summary>
/// Area levels plus tab caps (ADR 066), as stored in <c>group_memberships.PermissionOverrides</c> and
/// <c>group_roles.Permissions</c>: <c>"JobApplication=Edit;MailCheck=View;JobApplication.financial=Hidden"</c>.
/// <para>
/// A tab entry is a <b>cap</b>: the tab's effective level is <c>min(area level, cap)</c>, so a tab can only narrow
/// its page. No entry means "same as page", which is the same as a cap of Edit. Strings written before tabs existed
/// (areas only) parse exactly as before; unknown areas, tabs or levels are ignored.
/// </para>
/// </summary>
public sealed class PermissionSet
{
    public static PermissionSet Empty { get; } = new(new Dictionary<PermissionArea, AccessLevel>(), new Dictionary<string, AccessLevel>());

    public PermissionSet(
        IReadOnlyDictionary<PermissionArea, AccessLevel> areas,
        IReadOnlyDictionary<string, AccessLevel> tabs)
    {
        Areas = areas;
        Tabs = tabs;
    }

    public IReadOnlyDictionary<PermissionArea, AccessLevel> Areas { get; }

    /// <summary>Tab caps by canonical tab id ("JobApplication.financial").</summary>
    public IReadOnlyDictionary<string, AccessLevel> Tabs { get; }

    public bool IsEmpty => Areas.Count == 0 && Tabs.Count == 0;

    public AccessLevel? Area(PermissionArea area) => Areas.TryGetValue(area, out var level) ? level : null;

    public AccessLevel? Tab(PermissionTab tab) => Tabs.TryGetValue(tab.Id, out var level) ? level : null;

    public static PermissionSet Parse(string? text)
    {
        var areas = new Dictionary<PermissionArea, AccessLevel>();
        var tabs = new Dictionary<string, AccessLevel>(StringComparer.Ordinal);
        if (string.IsNullOrWhiteSpace(text))
        {
            return new PermissionSet(areas, tabs);
        }

        foreach (var part in text.Split(';', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            var pair = part.Split('=', 2, StringSplitOptions.TrimEntries);
            if (pair.Length != 2
                || !Enum.TryParse<AccessLevel>(pair[1], ignoreCase: true, out var level)
                || !Enum.IsDefined(level))
            {
                continue;
            }

            if (pair[0].Contains('.'))
            {
                if (PermissionTabs.FindById(pair[0]) is { } tab)
                {
                    tabs[tab.Id] = level;
                }
            }
            else if (Enum.TryParse<PermissionArea>(pair[0], ignoreCase: true, out var area)
                && Enum.IsDefined(area))
            {
                areas[area] = level;
            }
        }

        return new PermissionSet(areas, tabs);
    }

    /// <summary>Areas first (enum order), then tabs (catalog order). Stable, so equal sets format equally.</summary>
    public string Format()
    {
        var areas = Areas.OrderBy(pair => pair.Key).Select(pair => $"{pair.Key}={pair.Value}");
        var tabs = PermissionTabs.All
            .Where(tab => Tabs.ContainsKey(tab.Id))
            .Select(tab => $"{tab.Id}={Tabs[tab.Id]}");
        return string.Join(';', areas.Concat(tabs));
    }

    /// <summary>
    /// Validates and canonicalizes input from the API: area and level values must be defined, tab ids must be in the
    /// catalog (any case). Returns null and a message when something is not valid.
    /// </summary>
    public static PermissionSet? TryCreate(
        IReadOnlyDictionary<PermissionArea, AccessLevel>? areas,
        IReadOnlyDictionary<string, AccessLevel>? tabs,
        out string? error)
    {
        error = null;
        var cleanAreas = new Dictionary<PermissionArea, AccessLevel>();
        foreach (var pair in areas ?? new Dictionary<PermissionArea, AccessLevel>())
        {
            if (!Enum.IsDefined(pair.Key) || !Enum.IsDefined(pair.Value))
            {
                error = "Permission area or level is not valid.";
                return null;
            }

            cleanAreas[pair.Key] = pair.Value;
        }

        var cleanTabs = new Dictionary<string, AccessLevel>(StringComparer.Ordinal);
        foreach (var pair in tabs ?? new Dictionary<string, AccessLevel>())
        {
            var tab = PermissionTabs.FindById(pair.Key);
            if (tab is null)
            {
                error = $"\"{pair.Key}\" is not a known tab.";
                return null;
            }

            if (!Enum.IsDefined(pair.Value))
            {
                error = "Permission level is not valid.";
                return null;
            }

            cleanTabs[tab.Id] = pair.Value;
        }

        return new PermissionSet(cleanAreas, cleanTabs);
    }
}

/// <summary>Resolved access of one member: a level for every area and every catalog tab (ADR 066).</summary>
public sealed class EffectivePermissions
{
    public EffectivePermissions(
        IReadOnlyDictionary<PermissionArea, AccessLevel> areas,
        IReadOnlyDictionary<string, AccessLevel> tabs)
    {
        Areas = areas;
        Tabs = tabs;
    }

    public IReadOnlyDictionary<PermissionArea, AccessLevel> Areas { get; }

    /// <summary>Effective level of every catalog tab, by tab id.</summary>
    public IReadOnlyDictionary<string, AccessLevel> Tabs { get; }

    public AccessLevel Area(PermissionArea area) => Areas.TryGetValue(area, out var level) ? level : AccessLevel.Hidden;

    public static EffectivePermissions All(AccessLevel level) => new(
        GroupPermissions.Areas.ToDictionary(area => area, _ => level),
        PermissionTabs.All.ToDictionary(tab => tab.Id, _ => level));
}
