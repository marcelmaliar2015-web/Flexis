using Flexis.Application.MailCheck;
using Xunit;

namespace Flexis.Tests;

public sealed class InterviewInviteTimeTests
{
    private static MailInvitation Invite(string method, DateTimeOffset? start, DateTimeOffset? end, bool allDay = false) =>
        new(method, "Interview", start, end, null, allDay, null, null, null, null, 0, null, null, false);

    private static readonly DateTimeOffset Start = new(2026, 12, 30, 15, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Meeting_request_gives_exact_start_and_length()
    {
        var time = InterviewMailService.InviteTime(Invite(MailInvitationMethods.Request, Start, Start.AddMinutes(45)));
        Assert.Equal((Start, (int?)45), time);
    }

    [Fact]
    public void Unknown_method_with_start_still_counts_and_missing_end_leaves_length_open()
    {
        var time = InterviewMailService.InviteTime(Invite(MailInvitationMethods.Unknown, Start, null));
        Assert.Equal((Start, (int?)null), time);
    }

    [Theory]
    [InlineData(MailInvitationMethods.Cancel, false)]
    [InlineData(MailInvitationMethods.Reply, false)]
    [InlineData(MailInvitationMethods.Request, true)]
    public void Cancellations_replies_and_all_day_events_give_no_time(string method, bool allDay)
    {
        Assert.Null(InterviewMailService.InviteTime(Invite(method, Start, Start.AddHours(1), allDay)));
    }

    [Fact]
    public void No_invitation_or_no_start_gives_no_time()
    {
        Assert.Null(InterviewMailService.InviteTime(null));
        Assert.Null(InterviewMailService.InviteTime(Invite(MailInvitationMethods.Request, null, null)));
    }
}
