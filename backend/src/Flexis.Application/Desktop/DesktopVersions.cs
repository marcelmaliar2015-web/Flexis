namespace Flexis.Application.Desktop;

/// <summary>Semantic versions as Flexis Desktop uses them (MAJOR.MINOR.PATCH, optional -pre).</summary>
public static class DesktopVersions
{
    public static bool TryParse(string? value, out (int Major, int Minor, int Patch, string Pre) version)
    {
        version = default;
        var text = (value ?? string.Empty).Trim().TrimStart('v', 'V');
        var dash = text.IndexOf('-');
        var core = dash < 0 ? text : text[..dash];
        var pre = dash < 0 ? string.Empty : text[(dash + 1)..];
        var parts = core.Split('.');
        if (parts.Length != 3
            || !int.TryParse(parts[0], out var major) || major < 0
            || !int.TryParse(parts[1], out var minor) || minor < 0
            || !int.TryParse(parts[2], out var patch) || patch < 0
            || (pre.Length > 0 && !pre.All(ch => char.IsAsciiLetterOrDigit(ch) || ch == '.')))
        {
            return false;
        }

        version = (major, minor, patch, pre);
        return true;
    }

    public static bool IsValid(string? value) => TryParse(value, out _);

    /// <summary>Compares two versions; a pre-release sorts before its release.</summary>
    public static int Compare(string left, string right)
    {
        if (!TryParse(left, out var a) || !TryParse(right, out var b))
        {
            return string.CompareOrdinal(left, right);
        }

        var result = a.Major.CompareTo(b.Major);
        if (result == 0) result = a.Minor.CompareTo(b.Minor);
        if (result == 0) result = a.Patch.CompareTo(b.Patch);
        if (result == 0)
        {
            result = (a.Pre.Length == 0, b.Pre.Length == 0) switch
            {
                (true, true) => 0,
                (true, false) => 1,
                (false, true) => -1,
                _ => string.CompareOrdinal(a.Pre, b.Pre)
            };
        }

        return result;
    }
}
