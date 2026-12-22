using System.Globalization;
using System.Text.RegularExpressions;

namespace Flexis.Application.MailCheck;

public static class MailDates
{
    /// <summary>Parses a mail Date header ("Fri, 19 Dec 2026 10:00:00 +0000 (UTC)") or an ISO time.</summary>
    public static DateTimeOffset? Parse(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var cleaned = Regex.Replace(value, @"\([^)]*\)", string.Empty).Trim();
        cleaned = Regex.Replace(cleaned, @"\s+(UT|GMT|UTC)$", " +0000");
        return DateTimeOffset.TryParse(
            cleaned,
            CultureInfo.InvariantCulture,
            DateTimeStyles.AllowWhiteSpaces | DateTimeStyles.AssumeUniversal,
            out var parsed)
            ? parsed.ToUniversalTime()
            : null;
    }
}
