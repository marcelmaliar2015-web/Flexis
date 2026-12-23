namespace Flexis.Application.MailCheck;

/// <summary>Time zone helpers for calendar invitations (iCalendar TZIDs and Graph dateTimeTimeZone values).</summary>
public static class MailInvitationTime
{
    /// <summary>
    /// Finds a zone by Windows or IANA id, also in the forms calendars write them: quoted, or prefixed like
    /// "/mozilla.org/20050126_1/America/New_York" or "tzone://Microsoft/Utc".
    /// </summary>
    public static TimeZoneInfo? FindZone(string? id)
    {
        var trimmed = (id ?? string.Empty).Trim().Trim('"');
        if (trimmed.Length == 0)
        {
            return null;
        }

        if (trimmed.Equals("tzone://Microsoft/Utc", StringComparison.OrdinalIgnoreCase)
            || trimmed.Equals("Z", StringComparison.OrdinalIgnoreCase))
        {
            return TimeZoneInfo.Utc;
        }

        if (TryFind(trimmed) is { } direct)
        {
            return direct;
        }

        // "/mozilla.org/20050126_1/America/New_York" → try "America/New_York", then "New_York".
        var segments = trimmed.Split('/', StringSplitOptions.RemoveEmptyEntries);
        for (var take = Math.Min(3, segments.Length - 1); take >= 1; take--)
        {
            if (TryFind(string.Join('/', segments[^take..])) is { } suffix)
            {
                return suffix;
            }
        }

        return null;
    }

    /// <summary>IANA id for a zone when there is one (so browsers can format in it); otherwise the zone's own id.</summary>
    public static string? IanaId(TimeZoneInfo? zone, string? fallback = null)
    {
        if (zone is null)
        {
            var raw = (fallback ?? string.Empty).Trim().Trim('"');
            return raw.Length == 0 ? null : raw;
        }

        if (zone.HasIanaId)
        {
            return zone.Id;
        }

        return TimeZoneInfo.TryConvertWindowsIdToIanaId(zone.Id, out var iana) ? iana : zone.Id;
    }

    public static bool IsUtc(TimeZoneInfo? zone) =>
        zone is not null && (zone.Id is "UTC" or "Etc/UTC" or "Etc/GMT" or "GMT" or "Coordinated Universal Time"
            || zone == TimeZoneInfo.Utc);

    /// <summary>Wall-clock <paramref name="local"/> in <paramref name="zone"/> as UTC.</summary>
    public static DateTimeOffset ToUtc(DateTime local, TimeZoneInfo zone)
    {
        var unspecified = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        TimeSpan offset;
        if (zone.IsInvalidTime(unspecified))
        {
            // Inside a spring-forward gap: the clock jumps, use the offset before the jump.
            offset = zone.GetUtcOffset(unspecified.AddHours(-1));
        }
        else
        {
            offset = zone.GetUtcOffset(unspecified);
        }

        return new DateTimeOffset(unspecified, offset).ToUniversalTime();
    }

    private static TimeZoneInfo? TryFind(string id)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException or ArgumentException)
        {
            return null;
        }
    }
}
