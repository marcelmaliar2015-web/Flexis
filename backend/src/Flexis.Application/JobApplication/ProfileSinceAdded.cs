namespace Flexis.Application.JobApplication;

/// <summary>
/// Text of the profile sheet's "Since added" column. Applied rows (Applied or later): how long after Added the
/// Status became Applied, e.g. "Applied after 3 h 10 min" ("Applied" when that time is unknown). Other rows: time
/// passed since Added, e.g. "5 h 20 min". Blank without an Added time.
/// </summary>
public static class ProfileSinceAdded
{
    public const string AppliedPrefix = "Applied after ";

    public static string Text(DateTimeOffset? added, bool applied, DateTimeOffset? appliedAt, DateTimeOffset now)
    {
        if (added is not { } start)
        {
            return applied ? "Applied" : string.Empty;
        }

        if (applied)
        {
            return appliedAt is { } at && at >= start ? AppliedPrefix + Duration(at - start) : "Applied";
        }

        return Duration(now > start ? now - start : TimeSpan.Zero);
    }

    /// <summary>"45 min", "3 h 10 min", "2 d 4 h"; rounded down; under a minute → "&lt; 1 min".</summary>
    public static string Duration(TimeSpan span)
    {
        var minutes = (long)Math.Floor(span.TotalMinutes);
        if (minutes < 1)
        {
            return "< 1 min";
        }

        if (minutes < 60)
        {
            return $"{minutes} min";
        }

        if (minutes < 24 * 60)
        {
            var rest = minutes % 60;
            return rest > 0 ? $"{minutes / 60} h {rest} min" : $"{minutes / 60} h";
        }

        var hours = minutes % (24 * 60) / 60;
        return hours > 0 ? $"{minutes / (24 * 60)} d {hours} h" : $"{minutes / (24 * 60)} d";
    }
}
