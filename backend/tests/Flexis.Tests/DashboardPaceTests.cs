using Flexis.Application.Assistant;
using Flexis.Application.Dashboard;
using Xunit;

namespace Flexis.Tests;

public sealed class DashboardPaceTests
{
    private static readonly Guid James = Guid.NewGuid();
    private static readonly Guid Inaldo = Guid.NewGuid();

    // Group day starts at 05:00 UTC (UTC-5); "now" is 17:00 local on Wednesday Dec 23.
    private static readonly DateTimeOffset DayStart = new(2026, 12, 23, 5, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 22, 0, 0, TimeSpan.Zero);

    private static AssistantJobRecord Job(Guid profile, string key, DateTimeOffset? addedAt, string kind = "profile") =>
        new(profile, "P", $"Company {key}", "Engineer", "", "", "", "", "", kind, kind, "", key, null, "", "", addedAt, null);

    [Fact]
    public void Counts_follow_group_days_once_per_job_and_the_profile_filter()
    {
        var snapshot = new AssistantJobSnapshot(
            [
                Job(James, "a", DayStart.AddHours(1)),
                Job(James, "a", DayStart.AddHours(1), "archive"), // same job on an archive tab: counted once
                Job(James, "b", DayStart.AddHours(-2)), // yesterday evening
                Job(Inaldo, "c", DayStart.AddHours(3)),
                Job(James, "s", DayStart.AddHours(2), "search-base"), // not a profile sheet
            ],
            [
                new AssistantStatusEvent(James, "a", "Applied", DayStart.AddHours(2)),
                new AssistantStatusEvent(James, "a", "Applied", DayStart.AddHours(5)), // same job again: once
                new AssistantStatusEvent(James, "b", "Applied", DayStart.AddHours(-1)),
                new AssistantStatusEvent(Inaldo, "c", "Applied", DayStart.AddHours(4)),
                new AssistantStatusEvent(Inaldo, "c", "Interview", DayStart.AddHours(6)),
            ],
            [
                new AssistantInterviewRecord(James, "a", "Call", DayStart.AddHours(8), "NotStarted", DayStart.AddHours(8)),
                new AssistantInterviewRecord(James, "b", "Call", DayStart.AddHours(9), "Cancelled", DayStart.AddHours(9)),
            ],
            [],
            0);
        var weekStart = new DateTimeOffset(2026, 12, 21, 5, 0, 0, TimeSpan.Zero);

        var all = DashboardSummaryService.Pace(snapshot, DayStart, weekStart, "America/Bogota", null, Now);
        Assert.Equal(new DashboardPaceCountsDto(2, 2), all.Today);
        Assert.Equal(new DashboardPaceCountsDto(1, 1), all.Yesterday);
        Assert.Equal(new DashboardPaceCountsDto(3, 3), all.Week);
        Assert.Equal(14, all.Days.Count);
        Assert.Equal(DayStart, all.Days[^1].Start);
        Assert.Equal(2, all.Days[^1].Added);
        Assert.Equal(1, all.Days[^2].Applied);
        Assert.Single(all.Events, item => item.Kind == "interview");
        Assert.Equal(3, all.Events.Count(item => item.Kind == "applied"));

        var james = DashboardSummaryService.Pace(snapshot, DayStart, weekStart, "America/Bogota", James, Now);
        Assert.Equal(new DashboardPaceCountsDto(1, 1), james.Today);
        Assert.DoesNotContain(james.Events, item => item.ProfileId == Inaldo);
    }
}
