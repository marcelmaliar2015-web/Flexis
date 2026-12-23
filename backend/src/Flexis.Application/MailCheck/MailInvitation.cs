using System.Text.RegularExpressions;

namespace Flexis.Application.MailCheck;

/// <summary>What a calendar mail asks for (iCalendar METHOD / Graph meetingMessageType).</summary>
public static class MailInvitationMethods
{
    public const string Request = "request";
    public const string Cancel = "cancel";
    public const string Reply = "reply";
    public const string Publish = "publish";
    public const string Unknown = "unknown";

    public static string FromIcs(string? method) => (method ?? string.Empty).Trim().ToUpperInvariant() switch
    {
        "REQUEST" => Request,
        "CANCEL" => Cancel,
        "REPLY" or "COUNTER" or "DECLINECOUNTER" => Reply,
        "PUBLISH" => Publish,
        "ADD" or "REFRESH" => Request,
        _ => Unknown,
    };
}

public sealed record MailInvitationPerson(string? Name, string? Email);

/// <summary>
/// A calendar invitation carried by a mail (an iCalendar part or attachment, or Outlook's meeting message).
/// <paramref name="Start"/>/<paramref name="End"/> are UTC; for <paramref name="AllDay"/> events they are the dates at
/// midnight UTC and <paramref name="End"/> is exclusive. <paramref name="TimeZoneId"/> is the event's own zone (IANA
/// where it could be mapped), null when the event was in UTC or the zone is unknown.
/// </summary>
public sealed record MailInvitation(
    string Method,
    string? Title,
    DateTimeOffset? Start,
    DateTimeOffset? End,
    string? TimeZoneId,
    bool AllDay,
    string? Location,
    string? MeetingUrl,
    string? MeetingProvider,
    MailInvitationPerson? Organizer,
    int AttendeeCount,
    string? Uid,
    int? Sequence,
    bool Updated)
{
    /// <summary>One line for the mail classifier, e.g. "Calendar invitation: Interview, 2026-12-30 15:00–16:00 UTC, Zoom".</summary>
    public string Summary()
    {
        var kind = Method switch
        {
            MailInvitationMethods.Cancel => "Calendar cancellation",
            MailInvitationMethods.Reply => "Calendar reply",
            _ => Updated ? "Calendar invitation (updated)" : "Calendar invitation",
        };
        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(Title))
        {
            parts.Add(Title.Trim().Length > 120 ? Title.Trim()[..120] : Title.Trim());
        }

        if (Start is { } start)
        {
            var startUtc = start.UtcDateTime;
            if (AllDay)
            {
                var lastDay = End is { } allDayEnd ? allDayEnd.UtcDateTime.AddDays(-1) : startUtc;
                parts.Add(lastDay.Date > startUtc.Date
                    ? $"{startUtc:yyyy-MM-dd}–{lastDay:yyyy-MM-dd} (all day)"
                    : $"{startUtc:yyyy-MM-dd} (all day)");
            }
            else if (End is { } end)
            {
                var endUtc = end.UtcDateTime;
                parts.Add(endUtc.Date == startUtc.Date
                    ? $"{startUtc:yyyy-MM-dd HH:mm}–{endUtc:HH:mm} UTC"
                    : $"{startUtc:yyyy-MM-dd HH:mm}–{endUtc:yyyy-MM-dd HH:mm} UTC");
            }
            else
            {
                parts.Add($"{startUtc:yyyy-MM-dd HH:mm} UTC");
            }
        }

        if (!string.IsNullOrWhiteSpace(MeetingProvider))
        {
            parts.Add(MeetingProvider);
        }
        else if (!string.IsNullOrWhiteSpace(Location))
        {
            var location = Location.Trim().ReplaceLineEndings(" ");
            parts.Add(location.Length > 80 ? location[..80] : location);
        }

        return parts.Count == 0 ? kind : $"{kind}: {string.Join(", ", parts)}";
    }
}

/// <summary>Finds video-meeting join links (Zoom, Google Meet, Microsoft Teams, Webex) in free text.</summary>
public static partial class MailMeetingLinks
{
    [GeneratedRegex(@"https?://[^\s<>""'\\]+", RegexOptions.IgnoreCase)]
    private static partial Regex UrlPattern();

    /// <summary>The first meeting link in <paramref name="sources"/>, searched in order.</summary>
    public static string? Find(params string?[] sources)
    {
        foreach (var source in sources)
        {
            if (string.IsNullOrWhiteSpace(source))
            {
                continue;
            }

            foreach (Match match in UrlPattern().Matches(source))
            {
                var url = match.Value.TrimEnd('.', ',', ';', ')', ']', '>', '!', '?', ':');
                if (Provider(url) is not null)
                {
                    return url;
                }
            }
        }

        return null;
    }

    /// <summary>"Zoom", "Google Meet", "Microsoft Teams", "Webex", or null when the link is none of them.</summary>
    public static string? Provider(string? url)
    {
        if (string.IsNullOrWhiteSpace(url) || !Uri.TryCreate(url.Trim(), UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
        {
            return null;
        }

        var host = uri.Host.ToLowerInvariant();
        var path = uri.AbsolutePath;
        if (IsHost(host, "zoom.us") || IsHost(host, "zoomgov.com"))
        {
            return path.Length > 1 ? "Zoom" : null;
        }

        if (host == "meet.google.com")
        {
            return path.Length > 1 ? "Google Meet" : null;
        }

        if (host is "teams.microsoft.com" or "teams.live.com" or "teams.microsoft.us")
        {
            return path.Contains("meetup-join", StringComparison.OrdinalIgnoreCase)
                || path.StartsWith("/meet", StringComparison.OrdinalIgnoreCase)
                || path.StartsWith("/l/meet", StringComparison.OrdinalIgnoreCase)
                ? "Microsoft Teams"
                : null;
        }

        if (IsHost(host, "webex.com"))
        {
            return path.Length > 1 ? "Webex" : null;
        }

        return null;
    }

    private static bool IsHost(string host, string domain) =>
        host == domain || host.EndsWith("." + domain, StringComparison.Ordinal);
}
