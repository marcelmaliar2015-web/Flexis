using Flexis.Application.MailCheck;
using Xunit;

namespace Flexis.Tests;

/// <summary>All samples are synthetic (example.com addresses, made-up ids).</summary>
public sealed class IcsInvitationParserTests
{
    private static string Ics(params string[] lines) => string.Join("\r\n", lines) + "\r\n";

    [Fact]
    public void Google_calendar_invite_reads_utc_times_meet_link_organizer_and_escaped_text()
    {
        var ics = Ics(
            "BEGIN:VCALENDAR",
            "PRODID:-//Google Inc//Google Calendar 70.9054//EN",
            "VERSION:2.0",
            "CALSCALE:GREGORIAN",
            "METHOD:REQUEST",
            "BEGIN:VEVENT",
            "DTSTART:20261230T150000Z",
            "DTEND:20261230T154500Z",
            "DTSTAMP:20261223T101500Z",
            "ORGANIZER;CN=Jane Recruiter:mailto:jane.recruiter@example.com",
            "UID:abc123def456@google.com",
            "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=Jane Recruiter;X-NUM-GUESTS=0:mailto:jane.recruiter@example.com",
            "ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=candidate@example.com;X-NUM-GUESTS=0:mailto:candidate@example.com",
            "X-GOOGLE-CONFERENCE:https://meet.google.com/abc-defg-hij",
            "DESCRIPTION:Hi\\, looking forward to our chat\\; see you there.\\nJoin with Google Meet: https://meet.google.com/abc-defg-hij\\n\\nC:\\\\notes",
            "LOCATION:",
            "SEQUENCE:0",
            "STATUS:CONFIRMED",
            "SUMMARY:Interview: Backend Engineer @ Example Co",
            "TRANSP:OPAQUE",
            "BEGIN:VALARM",
            "ACTION:DISPLAY",
            "TRIGGER:-P0DT0H10M0S",
            "DESCRIPTION:This is an event reminder",
            "END:VALARM",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.Equal(MailInvitationMethods.Request, invite.Method);
        Assert.False(invite.Updated);
        Assert.Equal("Interview: Backend Engineer @ Example Co", invite.Title);
        Assert.Equal(new DateTimeOffset(2026, 12, 30, 15, 0, 0, TimeSpan.Zero), invite.Start);
        Assert.Equal(new DateTimeOffset(2026, 12, 30, 15, 45, 0, TimeSpan.Zero), invite.End);
        Assert.Null(invite.TimeZoneId);
        Assert.False(invite.AllDay);
        Assert.Null(invite.Location);
        Assert.Equal("https://meet.google.com/abc-defg-hij", invite.MeetingUrl);
        Assert.Equal("Google Meet", invite.MeetingProvider);
        Assert.Equal(new MailInvitationPerson("Jane Recruiter", "jane.recruiter@example.com"), invite.Organizer);
        Assert.Equal(2, invite.AttendeeCount);
        Assert.Equal("abc123def456@google.com", invite.Uid);
        Assert.Equal(0, invite.Sequence);
        Assert.Equal(
            "Calendar invitation: Interview: Backend Engineer @ Example Co, 2026-12-30 15:00–15:45 UTC, Google Meet",
            invite.Summary());
    }

    [Fact]
    public void Outlook_teams_invite_with_windows_tzid_converts_to_utc_and_finds_teams_link()
    {
        var ics = Ics(
            "BEGIN:VCALENDAR",
            "METHOD:REQUEST",
            "PRODID:Microsoft Exchange Server 2010",
            "VERSION:2.0",
            "BEGIN:VTIMEZONE",
            "TZID:Pacific Standard Time",
            "BEGIN:STANDARD",
            "DTSTART:16010101T020000",
            "TZOFFSETFROM:-0700",
            "TZOFFSETTO:-0800",
            "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=1SU;BYMONTH=11",
            "END:STANDARD",
            "BEGIN:DAYLIGHT",
            "DTSTART:16010101T020000",
            "TZOFFSETFROM:-0800",
            "TZOFFSETTO:-0700",
            "RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=2SU;BYMONTH=3",
            "END:DAYLIGHT",
            "END:VTIMEZONE",
            "BEGIN:VEVENT",
            "ORGANIZER;CN=\"Doe, John\":mailto:john.doe@example.com",
            "ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE;CN=Candidate:mailto:candidate@example.com",
            "DESCRIPTION;LANGUAGE=en-US:Microsoft Teams Need help?\\nJoin the meeting now <https://teams.microsoft.com/l/meetup-join/19%3ameeting_ZmFrZQ%40thread.v2/0?context=%7b%22Tid%22%3a%22x%22%7d>\\nMeeting ID: 123 456 789",
            "UID:040000008200E00074C5B7101A82E0080000000000000000000000000000000000000000",
            "SUMMARY;LANGUAGE=en-US:Technical interview",
            "DTSTART;TZID=Pacific Standard Time:20270115T100000",
            "DTEND;TZID=Pacific Standard Time:20270115T110000",
            "CLASS:PUBLIC",
            "PRIORITY:5",
            "SEQUENCE:2",
            "LOCATION;LANGUAGE=en-US:Microsoft Teams Meeting",
            "X-MICROSOFT-CDO-BUSYSTATUS:TENTATIVE",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.Equal(MailInvitationMethods.Request, invite.Method);
        Assert.True(invite.Updated);
        Assert.Equal(2, invite.Sequence);
        Assert.Equal("Technical interview", invite.Title);
        Assert.Equal(new DateTimeOffset(2027, 1, 15, 18, 0, 0, TimeSpan.Zero), invite.Start);
        Assert.Equal(new DateTimeOffset(2027, 1, 15, 19, 0, 0, TimeSpan.Zero), invite.End);
        Assert.Equal("America/Los_Angeles", invite.TimeZoneId);
        Assert.Equal("Microsoft Teams Meeting", invite.Location);
        Assert.Equal("Microsoft Teams", invite.MeetingProvider);
        Assert.StartsWith("https://teams.microsoft.com/l/meetup-join/19%3ameeting_ZmFrZQ%40thread.v2/0?context=", invite.MeetingUrl);
        Assert.Equal(new MailInvitationPerson("Doe, John", "john.doe@example.com"), invite.Organizer);
        Assert.Equal(1, invite.AttendeeCount);
        Assert.StartsWith("Calendar invitation (updated): Technical interview, 2027-01-15 18:00–19:00 UTC", invite.Summary());
    }

    [Fact]
    public void Iana_tzid_is_converted_with_daylight_saving()
    {
        var ics = Ics(
            "BEGIN:VCALENDAR",
            "METHOD:REQUEST",
            "BEGIN:VEVENT",
            "DTSTART;TZID=Europe/Berlin:20270701T090000",
            "DTEND;TZID=Europe/Berlin:20270701T093000",
            "SUMMARY:Screening call",
            "LOCATION:https://example.zoom.us/j/1234567890?pwd=abc",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.Equal(new DateTimeOffset(2027, 7, 1, 7, 0, 0, TimeSpan.Zero), invite.Start);
        Assert.Equal(new DateTimeOffset(2027, 7, 1, 7, 30, 0, TimeSpan.Zero), invite.End);
        Assert.Equal("Europe/Berlin", invite.TimeZoneId);
        Assert.Equal("https://example.zoom.us/j/1234567890?pwd=abc", invite.MeetingUrl);
        Assert.Equal("Zoom", invite.MeetingProvider);
    }

    [Theory]
    [InlineData("20270115T100000", 9)]
    [InlineData("20270715T100000", 8)]
    public void Unknown_tzid_uses_the_calendars_own_vtimezone_rules(string start, int expectedUtcHour)
    {
        var ics = Ics(
            "BEGIN:VCALENDAR",
            "METHOD:REQUEST",
            "BEGIN:VTIMEZONE",
            "TZID:Customized Time Zone",
            "BEGIN:STANDARD",
            "DTSTART:16010101T030000",
            "TZOFFSETFROM:+0200",
            "TZOFFSETTO:+0100",
            "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=10",
            "END:STANDARD",
            "BEGIN:DAYLIGHT",
            "DTSTART:16010101T020000",
            "TZOFFSETFROM:+0100",
            "TZOFFSETTO:+0200",
            "RRULE:FREQ=YEARLY;BYDAY=-1SU;BYMONTH=3",
            "END:DAYLIGHT",
            "END:VTIMEZONE",
            "BEGIN:VEVENT",
            $"DTSTART;TZID=\"Customized Time Zone\":{start}",
            "DURATION:PT45M",
            "SUMMARY:Panel",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.Equal(expectedUtcHour, invite.Start!.Value.UtcDateTime.Hour);
        Assert.Equal(invite.Start.Value.AddMinutes(45), invite.End);
        Assert.Equal("Customized Time Zone", invite.TimeZoneId);
    }

    [Fact]
    public void All_day_event_keeps_dates_and_exclusive_end()
    {
        var ics = Ics(
            "BEGIN:VCALENDAR",
            "METHOD:PUBLISH",
            "BEGIN:VEVENT",
            "DTSTART;VALUE=DATE:20270201",
            "DTEND;VALUE=DATE:20270203",
            "SUMMARY:Onsite interview days",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.True(invite.AllDay);
        Assert.Equal(MailInvitationMethods.Publish, invite.Method);
        Assert.Equal(new DateTimeOffset(2027, 2, 1, 0, 0, 0, TimeSpan.Zero), invite.Start);
        Assert.Equal(new DateTimeOffset(2027, 2, 3, 0, 0, 0, TimeSpan.Zero), invite.End);
        Assert.Null(invite.TimeZoneId);
        Assert.Equal("Calendar invitation: Onsite interview days, 2027-02-01–2027-02-02 (all day)", invite.Summary());
    }

    [Fact]
    public void All_day_without_end_lasts_one_day()
    {
        var invite = IcsInvitationParser.Parse(Ics(
            "BEGIN:VCALENDAR",
            "BEGIN:VEVENT",
            "DTSTART:20270201",
            "SUMMARY:Take-home due",
            "END:VEVENT",
            "END:VCALENDAR"));

        Assert.NotNull(invite);
        Assert.True(invite.AllDay);
        Assert.Equal(MailInvitationMethods.Unknown, invite.Method);
        Assert.Equal(new DateTimeOffset(2027, 2, 2, 0, 0, 0, TimeSpan.Zero), invite.End);
    }

    [Fact]
    public void Folded_lines_are_unfolded_with_space_and_tab_and_lf_only_endings()
    {
        var ics = string.Join("\n",
            "BEGIN:VCALENDAR",
            "METHOD:REQUEST",
            "BEGIN:VEVENT",
            "DTSTART:20270310T140000Z",
            "DTEND:20270310T150000Z",
            "SUMMARY:Final round interview with the engineering ma",
            " nagement team",
            "ORGANIZER;CN=\"Talent: Team\":mai",
            "\tlto:talent@example.com",
            "DESCRIPTION:Join: https://example.webex.com/meet/abc",
            " def",
            "END:VEVENT",
            "END:VCALENDAR");

        var invite = IcsInvitationParser.Parse(ics);

        Assert.NotNull(invite);
        Assert.Equal("Final round interview with the engineering management team", invite.Title);
        Assert.Equal(new MailInvitationPerson("Talent: Team", "talent@example.com"), invite.Organizer);
        Assert.Equal("https://example.webex.com/meet/abcdef", invite.MeetingUrl);
        Assert.Equal("Webex", invite.MeetingProvider);
    }

    [Fact]
    public void Cancel_method_is_a_cancellation()
    {
        var invite = IcsInvitationParser.Parse(Ics(
            "BEGIN:VCALENDAR",
            "METHOD:CANCEL",
            "BEGIN:VEVENT",
            "DTSTART:20270105T160000Z",
            "DTEND:20270105T170000Z",
            "SUMMARY:Canceled: Interview",
            "UID:cancel-1@example.com",
            "SEQUENCE:3",
            "STATUS:CANCELLED",
            "END:VEVENT",
            "END:VCALENDAR"));

        Assert.NotNull(invite);
        Assert.Equal(MailInvitationMethods.Cancel, invite.Method);
        Assert.False(invite.Updated);
        Assert.StartsWith("Calendar cancellation: Canceled: Interview, 2027-01-05 16:00–17:00 UTC", invite.Summary());
    }

    [Fact]
    public void Cancelled_status_without_method_is_a_cancellation()
    {
        var invite = IcsInvitationParser.Parse(Ics(
            "BEGIN:VCALENDAR",
            "BEGIN:VEVENT",
            "DTSTART:20270105T160000Z",
            "STATUS:CANCELLED",
            "END:VEVENT",
            "END:VCALENDAR"));

        Assert.NotNull(invite);
        Assert.Equal(MailInvitationMethods.Cancel, invite.Method);
        Assert.Null(invite.End);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("BEGIN:VCALENDAR\r\nBEGIN:VTODO\r\nSUMMARY:x\r\nEND:VTODO\r\nEND:VCALENDAR")]
    [InlineData("not a calendar at all")]
    public void Input_without_an_event_gives_null(string? ics)
    {
        Assert.Null(IcsInvitationParser.Parse(ics));
    }

    [Fact]
    public void Unescape_handles_all_escapes()
    {
        Assert.Equal("a,b;c\\d\ne\nf", IcsInvitationParser.Unescape("a\\,b\\;c\\\\d\\ne\\Nf"));
    }

    [Theory]
    [InlineData("See https://example.com/careers and https://us02web.zoom.us/j/8765?pwd=x.", "https://us02web.zoom.us/j/8765?pwd=x", "Zoom")]
    [InlineData("https://teams.microsoft.com/l/channel/abc", null, null)]
    [InlineData("https://meet.google.com/", null, null)]
    [InlineData("https://teams.live.com/meet/9876543210", "https://teams.live.com/meet/9876543210", "Microsoft Teams")]
    public void Meeting_links_are_recognized(string text, string? url, string? provider)
    {
        var found = MailMeetingLinks.Find(text);
        Assert.Equal(url, found);
        Assert.Equal(provider, MailMeetingLinks.Provider(found));
    }

    [Fact]
    public void Classifier_text_includes_the_invitation_line()
    {
        var invite = IcsInvitationParser.Parse(Ics(
            "BEGIN:VCALENDAR",
            "METHOD:REQUEST",
            "BEGIN:VEVENT",
            "DTSTART:20270105T160000Z",
            "DTEND:20270105T170000Z",
            "SUMMARY:Interview",
            "LOCATION:https://meet.google.com/aaa-bbbb-ccc",
            "END:VEVENT",
            "END:VCALENDAR"));
        var message = new MailMessageContent(
            "id", "thread", "Invitation: Interview", "Recruiter <r@example.com>", "Tue, 5 Jan 2027", "snippet",
            "Body text", [], null, invite);

        var text = MailCheckMailText.FormatForClassification(message);

        Assert.Contains(
            "Subject: Invitation: Interview\nCalendar invitation: Interview, 2027-01-05 16:00–17:00 UTC, Google Meet\n\nBody text",
            text);
    }
}
