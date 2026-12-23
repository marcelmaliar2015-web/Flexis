using Flexis.Application.JobApplication.Fetch;
using Flexis.Domain.JobApplication;
using Xunit;

namespace Flexis.Tests;

public sealed class CompanyDirectoryTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Lookup_candidates_use_the_slug_then_the_name()
    {
        Assert.Equal(["acme-labs", "acmelabs"], BoardLookupService.Candidates("Acme Labs, Inc.", "acme-labs"));
        Assert.Equal(["northwind"], BoardLookupService.Candidates("Northwind", null));
        Assert.Empty(BoardLookupService.Candidates("", null));
    }

    [Fact]
    public void Titles_match_exactly_or_by_containment()
    {
        var wanted = new HashSet<string> { "senior backend engineer" };
        Assert.True(BoardLookupService.SameTitle("senior backend engineer", wanted));
        Assert.True(BoardLookupService.SameTitle("senior backend engineer, payments", wanted));
        Assert.False(BoardLookupService.SameTitle("designer", wanted));
    }

    [Fact]
    public void Activity_tells_active_open_quiet_and_never_apart()
    {
        var feed = Guid.NewGuid();
        var board = Guid.NewGuid();
        Assert.Equal("unread", FetchCompanyStatisticsService.Activity(null, null, Now));
        Assert.Equal("active", FetchCompanyStatisticsService.Activity(null, Now.AddDays(-2), Now));

        var stat = JobFetchBoardFeedStat.Create(Guid.NewGuid(), feed, board, Now.AddDays(-20));
        stat.RecordRead(Now.AddDays(-20), 40, 0, 0);
        Assert.Equal("never", FetchCompanyStatisticsService.Activity(stat, null, Now));

        stat.RecordRead(Now.AddDays(-10), 40, 3, 1);
        stat.RecordRead(Now.AddDays(-1), 40, 2, 0);
        Assert.Equal("open", FetchCompanyStatisticsService.Activity(stat, null, Now));

        stat.RecordRead(Now, 40, 0, 0);
        Assert.Equal("quiet", FetchCompanyStatisticsService.Activity(stat, null, Now));

        stat.RecordRead(Now, 40, 1, 1);
        Assert.Equal("active", FetchCompanyStatisticsService.Activity(stat, null, Now));
    }

    [Fact]
    public void Engine_lookup_setting_is_validated_and_kept_only_where_supported()
    {
        var engines = FeedEngineSettings.Normalize(
        [
            new FeedEngineSettings("himalayas", true, null, [], "all"),
            new FeedEngineSettings("jobright", true, null, null, "matching"),
            new FeedEngineSettings("greenhouse", true, null, null, "all"),
        ]);
        Assert.Equal("all", engines.Single(item => item.Engine == "himalayas").CompanyLookup);
        Assert.Equal("matching", engines.Single(item => item.Engine == "jobright").CompanyLookup);
        Assert.Null(engines.Single(item => item.Engine == "greenhouse").CompanyLookup);
        Assert.Throws<Flexis.Application.Common.ValidationFailedException>(() =>
            FeedEngineSettings.Normalize([new FeedEngineSettings("himalayas", true, null, [], "everything")]));
    }
}
