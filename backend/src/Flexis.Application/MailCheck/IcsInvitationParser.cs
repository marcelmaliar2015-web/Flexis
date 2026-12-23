using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;

namespace Flexis.Application.MailCheck;

/// <summary>
/// Reads the first event of an iCalendar (RFC 5545) invitation: line unfolding, escaped text, parameters
/// (TZID, VALUE=DATE), UTC / zoned / floating / all-day times, VTIMEZONE rules when the zone id is unknown, and the
/// calendar's METHOD. Not a full iCalendar implementation: recurrence is ignored (the first occurrence is shown).
/// </summary>
public static partial class IcsInvitationParser
{
    /// <summary>The invitation in <paramref name="ics"/>, or null when it holds no event.</summary>
    public static MailInvitation? Parse(string? ics)
    {
        if (string.IsNullOrWhiteSpace(ics) || !ics.Contains("BEGIN:VEVENT", StringComparison.OrdinalIgnoreCase))
        {
            return null;
        }

        var root = BuildTree(ics);
        var calendar = root.Children.FirstOrDefault(child => child.Name == "VCALENDAR") ?? root;
        var vevent = FindFirst(calendar, "VEVENT");
        if (vevent is null)
        {
            return null;
        }

        var context = new ZoneContext(calendar, calendar.Value("X-WR-TIMEZONE"));
        var start = ReadTime(vevent.Property("DTSTART"), context);
        var end = ReadTime(vevent.Property("DTEND"), context);
        var allDay = start?.AllDay ?? false;
        DateTimeOffset? endUtc = end?.Utc;
        if (endUtc is null && start is { } startTime)
        {
            var duration = ParseDuration(vevent.Value("DURATION"));
            endUtc = duration is { } length
                ? startTime.Utc + length
                : allDay ? startTime.Utc.AddDays(1) : null;
        }

        var method = MailInvitationMethods.FromIcs(calendar.Value("METHOD"));
        if (string.Equals(vevent.Value("STATUS")?.Trim(), "CANCELLED", StringComparison.OrdinalIgnoreCase))
        {
            method = MailInvitationMethods.Cancel;
        }

        var sequence = int.TryParse(vevent.Value("SEQUENCE")?.Trim(), NumberStyles.Integer, CultureInfo.InvariantCulture, out var seq)
            ? seq
            : (int?)null;
        var location = Clean(Unescape(vevent.Value("LOCATION")));
        var meetingUrl = MailMeetingLinks.Find(
            vevent.Value("X-GOOGLE-CONFERENCE"),
            vevent.Value("X-MICROSOFT-SKYPETEAMSMEETINGURL"),
            vevent.Value("CONFERENCE"),
            vevent.Value("URL"),
            location,
            Unescape(vevent.Value("DESCRIPTION")),
            Unescape(vevent.Value("X-ALT-DESC")));

        var organizer = vevent.Property("ORGANIZER") is { } organizerProperty
            ? new MailInvitationPerson(
                Clean(organizerProperty.Parameter("CN")),
                Clean(StripMailto(organizerProperty.Value)))
            : null;

        return new MailInvitation(
            method,
            Clean(Unescape(vevent.Value("SUMMARY"))),
            start?.Utc,
            endUtc,
            start?.ZoneId,
            allDay,
            location,
            meetingUrl,
            MailMeetingLinks.Provider(meetingUrl),
            organizer is { Name: null, Email: null } ? null : organizer,
            vevent.Properties.Count(property => property.Name == "ATTENDEE"),
            Clean(vevent.Value("UID")),
            sequence,
            method == MailInvitationMethods.Request && sequence is > 0);
    }

    /// <summary>Undoes iCalendar TEXT escaping: \n, \N, \\, \;, \,.</summary>
    public static string? Unescape(string? value)
    {
        if (value is null || !value.Contains('\\'))
        {
            return value;
        }

        var builder = new StringBuilder(value.Length);
        for (var i = 0; i < value.Length; i++)
        {
            var c = value[i];
            if (c != '\\' || i + 1 >= value.Length)
            {
                builder.Append(c);
                continue;
            }

            var next = value[++i];
            switch (next)
            {
                case 'n':
                case 'N':
                    builder.Append('\n');
                    break;
                case '\\':
                case ';':
                case ',':
                case ':':
                case '"':
                    builder.Append(next);
                    break;
                default:
                    builder.Append(c).Append(next);
                    break;
            }
        }

        return builder.ToString();
    }

    private static string? Clean(string? value)
    {
        var trimmed = value?.Trim();
        return string.IsNullOrEmpty(trimmed) ? null : trimmed;
    }

    private static string StripMailto(string value)
    {
        var trimmed = value.Trim();
        return trimmed.StartsWith("mailto:", StringComparison.OrdinalIgnoreCase) ? trimmed[7..] : trimmed;
    }

    // ---- Tree ----

    private sealed class Component(string name)
    {
        public string Name { get; } = name;

        public List<Property> Properties { get; } = [];

        public List<Component> Children { get; } = [];

        public Property? Property(string name) => Properties.FirstOrDefault(property => property.Name == name);

        public string? Value(string name) => Property(name)?.Value;
    }

    private sealed record Property(string Name, IReadOnlyDictionary<string, string> Parameters, string Value)
    {
        public string? Parameter(string name) => Parameters.TryGetValue(name, out var value) ? value : null;
    }

    private static Component BuildTree(string ics)
    {
        var root = new Component(string.Empty);
        var stack = new Stack<Component>();
        stack.Push(root);
        foreach (var line in Unfold(ics))
        {
            if (ParseLine(line) is not { } property)
            {
                continue;
            }

            if (property.Name == "BEGIN")
            {
                var child = new Component(property.Value.Trim().ToUpperInvariant());
                stack.Peek().Children.Add(child);
                stack.Push(child);
            }
            else if (property.Name == "END")
            {
                if (stack.Count > 1)
                {
                    stack.Pop();
                }
            }
            else
            {
                stack.Peek().Properties.Add(property);
            }
        }

        return root;
    }

    private static Component? FindFirst(Component component, string name)
    {
        foreach (var child in component.Children)
        {
            if (child.Name == name)
            {
                return child;
            }

            if (FindFirst(child, name) is { } nested)
            {
                return nested;
            }
        }

        return null;
    }

    /// <summary>Joins folded lines (a line break followed by a space or tab continues the previous line).</summary>
    private static IEnumerable<string> Unfold(string ics)
    {
        var lines = ics.Replace("\r\n", "\n").Replace('\r', '\n').Split('\n');
        StringBuilder? current = null;
        foreach (var line in lines)
        {
            if (line.Length > 0 && (line[0] == ' ' || line[0] == '\t') && current is not null)
            {
                current.Append(line, 1, line.Length - 1);
                continue;
            }

            if (current is not null)
            {
                yield return current.ToString();
            }

            current = new StringBuilder(line);
        }

        if (current is not null)
        {
            yield return current.ToString();
        }
    }

    /// <summary>NAME;PARAM=a;PARAM2="b:c":value — colons and semicolons inside quotes belong to the parameter.</summary>
    private static Property? ParseLine(string line)
    {
        if (string.IsNullOrWhiteSpace(line))
        {
            return null;
        }

        var inQuotes = false;
        var colon = -1;
        var separators = new List<int>();
        for (var i = 0; i < line.Length; i++)
        {
            var c = line[i];
            if (c == '"')
            {
                inQuotes = !inQuotes;
            }
            else if (!inQuotes && c == ';')
            {
                separators.Add(i);
            }
            else if (!inQuotes && c == ':')
            {
                colon = i;
                break;
            }
        }

        if (colon <= 0)
        {
            return null;
        }

        var nameEnd = separators.Count > 0 ? separators[0] : colon;
        var name = line[..nameEnd].Trim().ToUpperInvariant();
        if (name.Length == 0)
        {
            return null;
        }

        var parameters = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var index = 0; index < separators.Count; index++)
        {
            var from = separators[index] + 1;
            var to = index + 1 < separators.Count ? separators[index + 1] : colon;
            var pair = line[from..to];
            var equals = pair.IndexOf('=');
            if (equals <= 0)
            {
                continue;
            }

            var value = pair[(equals + 1)..].Trim();
            if (value.Length >= 2 && value[0] == '"' && value[^1] == '"')
            {
                value = value[1..^1];
            }

            parameters[pair[..equals].Trim()] = value;
        }

        return new Property(name, parameters, line[(colon + 1)..]);
    }

    // ---- Times ----

    private sealed record EventTime(DateTimeOffset Utc, bool AllDay, string? ZoneId);

    private sealed class ZoneContext(Component calendar, string? defaultZone)
    {
        public Component Calendar { get; } = calendar;

        public string? DefaultZone { get; } = string.IsNullOrWhiteSpace(defaultZone) ? null : defaultZone.Trim();
    }

    private static EventTime? ReadTime(Property? property, ZoneContext context)
    {
        if (property is null)
        {
            return null;
        }

        var value = property.Value.Trim();
        // A list (RDATE-like) or a period is not expected here; take the first value.
        var comma = value.IndexOf(',');
        if (comma > 0)
        {
            value = value[..comma];
        }

        var isDate = string.Equals(property.Parameter("VALUE"), "DATE", StringComparison.OrdinalIgnoreCase)
            || (value.Length == 8 && value.All(char.IsAsciiDigit));
        if (isDate)
        {
            if (!DateTime.TryParseExact(value[..Math.Min(8, value.Length)], "yyyyMMdd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date))
            {
                return null;
            }

            return new EventTime(new DateTimeOffset(date, TimeSpan.Zero), true, null);
        }

        var utc = value.EndsWith('Z') || value.EndsWith('z');
        if (!TryParseLocal(utc ? value[..^1] : value, out var local))
        {
            return null;
        }

        if (utc)
        {
            return new EventTime(new DateTimeOffset(local, TimeSpan.Zero), false, null);
        }

        var tzid = property.Parameter("TZID") ?? context.DefaultZone;
        if (string.IsNullOrWhiteSpace(tzid))
        {
            // Floating time with no zone anywhere: show it as UTC.
            return new EventTime(new DateTimeOffset(local, TimeSpan.Zero), false, null);
        }

        var zone = MailInvitationTime.FindZone(tzid)
            ?? MailInvitationTime.FindZone(VTimeZone(context.Calendar, tzid)?.Value("X-LIC-LOCATION"));
        if (zone is not null)
        {
            return new EventTime(
                MailInvitationTime.ToUtc(local, zone),
                false,
                MailInvitationTime.IsUtc(zone) ? null : MailInvitationTime.IanaId(zone));
        }

        // Unknown id: use the calendar's own VTIMEZONE rules, else treat as UTC but keep the id.
        var offset = VTimeZone(context.Calendar, tzid) is { } definition ? OffsetFromRules(definition, local) : null;
        return new EventTime(
            new DateTimeOffset(local, offset ?? TimeSpan.Zero).ToUniversalTime(),
            false,
            tzid.Trim());
    }

    private static bool TryParseLocal(string value, out DateTime local) =>
        DateTime.TryParseExact(
            value,
            ["yyyyMMdd'T'HHmmss", "yyyyMMdd'T'HHmm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm"],
            CultureInfo.InvariantCulture,
            DateTimeStyles.None,
            out local);

    private static Component? VTimeZone(Component calendar, string tzid)
    {
        var wanted = tzid.Trim().Trim('"');
        return calendar.Children.FirstOrDefault(child =>
            child.Name == "VTIMEZONE"
            && string.Equals(child.Value("TZID")?.Trim().Trim('"'), wanted, StringComparison.OrdinalIgnoreCase));
    }

    /// <summary>
    /// The UTC offset a VTIMEZONE gives <paramref name="local"/>: the STANDARD/DAYLIGHT observance whose most recent
    /// onset (yearly RRULE with BYMONTH/BYDAY, or its DTSTART) is at or before the time.
    /// </summary>
    private static TimeSpan? OffsetFromRules(Component vtimezone, DateTime local)
    {
        DateTime? bestOnset = null;
        TimeSpan? bestOffset = null;
        foreach (var observance in vtimezone.Children.Where(child => child.Name is "STANDARD" or "DAYLIGHT"))
        {
            if (ParseOffset(observance.Value("TZOFFSETTO")) is not { } offset)
            {
                continue;
            }

            if (!TryParseLocal((observance.Value("DTSTART") ?? string.Empty).Trim(), out var dtStart))
            {
                dtStart = new DateTime(1601, 1, 1);
            }

            foreach (var year in new[] { local.Year, local.Year - 1 })
            {
                var onset = Onset(observance.Value("RRULE"), dtStart, year);
                if (onset is { } at && at <= local && at >= dtStart && (bestOnset is null || at > bestOnset))
                {
                    bestOnset = at;
                    bestOffset = offset;
                }
            }
        }

        if (bestOffset is not null)
        {
            return bestOffset;
        }

        // Before every onset: the STANDARD offset is the best guess.
        var standard = vtimezone.Children.FirstOrDefault(child => child.Name == "STANDARD")
            ?? vtimezone.Children.FirstOrDefault(child => child.Name == "DAYLIGHT");
        return ParseOffset(standard?.Value("TZOFFSETTO"));
    }

    private static DateTime? Onset(string? rrule, DateTime dtStart, int year)
    {
        if (string.IsNullOrWhiteSpace(rrule))
        {
            return dtStart;
        }

        var parts = rrule.Split(';', StringSplitOptions.RemoveEmptyEntries)
            .Select(part => part.Split('=', 2))
            .Where(pair => pair.Length == 2)
            .GroupBy(pair => pair[0].Trim().ToUpperInvariant())
            .ToDictionary(group => group.Key, group => group.First()[1].Trim());
        if (!parts.TryGetValue("FREQ", out var freq) || !freq.Equals("YEARLY", StringComparison.OrdinalIgnoreCase))
        {
            return dtStart;
        }

        var month = parts.TryGetValue("BYMONTH", out var byMonth) && int.TryParse(byMonth, out var m) && m is >= 1 and <= 12
            ? m
            : dtStart.Month;
        var time = dtStart.TimeOfDay;
        if (parts.TryGetValue("BYDAY", out var byDay) && ByDayPattern().Match(byDay) is { Success: true } match)
        {
            var nth = match.Groups[1].Value.Length == 0 ? 1 : int.Parse(match.Groups[1].Value, CultureInfo.InvariantCulture);
            var weekday = match.Groups[2].Value.ToUpperInvariant() switch
            {
                "SU" => DayOfWeek.Sunday,
                "MO" => DayOfWeek.Monday,
                "TU" => DayOfWeek.Tuesday,
                "WE" => DayOfWeek.Wednesday,
                "TH" => DayOfWeek.Thursday,
                "FR" => DayOfWeek.Friday,
                _ => DayOfWeek.Saturday,
            };
            DateTime day;
            if (nth > 0)
            {
                day = new DateTime(year, month, 1);
                while (day.DayOfWeek != weekday)
                {
                    day = day.AddDays(1);
                }

                day = day.AddDays(7 * (nth - 1));
                if (day.Month != month)
                {
                    day = day.AddDays(-7);
                }
            }
            else
            {
                day = new DateTime(year, month, DateTime.DaysInMonth(year, month));
                while (day.DayOfWeek != weekday)
                {
                    day = day.AddDays(-1);
                }

                day = day.AddDays(7 * (nth + 1));
                if (day.Month != month)
                {
                    day = day.AddDays(7);
                }
            }

            return day + time;
        }

        var dayOfMonth = parts.TryGetValue("BYMONTHDAY", out var byMonthDay) && int.TryParse(byMonthDay, out var d) && d is >= 1 and <= 31
            ? d
            : dtStart.Day;
        return new DateTime(year, month, Math.Min(dayOfMonth, DateTime.DaysInMonth(year, month))) + time;
    }

    [GeneratedRegex(@"^([+-]?\d{1,2})?(SU|MO|TU|WE|TH|FR|SA)", RegexOptions.IgnoreCase)]
    private static partial Regex ByDayPattern();

    private static TimeSpan? ParseOffset(string? value)
    {
        var text = (value ?? string.Empty).Trim();
        if (text.Length < 5 || (text[0] != '+' && text[0] != '-') || !text[1..].All(char.IsAsciiDigit))
        {
            return null;
        }

        var hours = int.Parse(text.AsSpan(1, 2), CultureInfo.InvariantCulture);
        var minutes = int.Parse(text.AsSpan(3, 2), CultureInfo.InvariantCulture);
        var seconds = text.Length >= 7 ? int.Parse(text.AsSpan(5, 2), CultureInfo.InvariantCulture) : 0;
        var offset = new TimeSpan(hours, minutes, seconds);
        return text[0] == '-' ? -offset : offset;
    }

    [GeneratedRegex(@"^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$", RegexOptions.IgnoreCase)]
    private static partial Regex DurationPattern();

    private static TimeSpan? ParseDuration(string? value)
    {
        var match = DurationPattern().Match((value ?? string.Empty).Trim());
        if (!match.Success || match.Value.Length <= 1)
        {
            return null;
        }

        int Group(int index) => match.Groups[index].Success ? int.Parse(match.Groups[index].Value, CultureInfo.InvariantCulture) : 0;
        var duration = new TimeSpan(Group(2) * 7 + Group(3), Group(4), Group(5), Group(6));
        return match.Groups[1].Value == "-" ? -duration : duration;
    }
}
