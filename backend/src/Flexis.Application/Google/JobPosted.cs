using System.Globalization;

namespace Flexis.Application.Google;

/// <summary>When a job was posted, read from the "Posted: yyyy-MM-dd HH:mm:ss" (UTC) line of a fetched JD.</summary>
public static class JobPosted
{
    public static DateTimeOffset? FromJd(string? jd)
    {
        var value = JobSalary.Fact(jd, "Posted:");
        return DateTime.TryParseExact(
            value,
            "yyyy-MM-dd HH:mm:ss",
            CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal,
            out var parsed)
            ? new DateTimeOffset(parsed, TimeSpan.Zero)
            : null;
    }

    /// <summary>"45 min", "3 h 10 min", "2 d 4 h"; under a minute → "&lt; 1 min".</summary>
    public static string Duration(TimeSpan span)
    {
        var minutes = (long)Math.Round(Math.Abs(span.TotalMinutes));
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
