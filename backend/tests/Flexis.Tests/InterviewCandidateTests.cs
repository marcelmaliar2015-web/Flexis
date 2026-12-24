using Flexis.Application.JobApplication;
using Xunit;

namespace Flexis.Tests;

public sealed class InterviewCandidateTests
{
    private static readonly Guid Profile = Guid.NewGuid();

    private static InterviewRowOptionDto Row(string key, string company, string position, string status = "Applied") =>
        new(Profile, "James Bottoms", key, "", company, position, "", status, "", null);

    private static readonly IReadOnlyList<InterviewRowOptionDto> Rows =
    [
        Row("a", "Eaton", "Lead Power Systems Controls Engineer"),
        Row("b", "Suburban Propane", "Renewable Natural Gas (RNG) Controls Engineer"),
        Row("c", "The State Group", "Controls Engineer - North Bay"),
    ];

    [Fact]
    public void Mail_from_a_scheduling_service_with_no_company_matches_the_row_by_job_title()
    {
        var found = JobInterviewService.Candidates(Rows, "", "Controls Engineer - North Bay", "noreply@invite.cronofy.com");

        var row = Assert.Single(found);
        Assert.Equal("c", row.ListingKey);
        Assert.Equal("title", row.Match);
    }

    [Fact]
    public void Company_match_still_wins_over_title()
    {
        var found = JobInterviewService.Candidates(Rows, "Eaton", "Controls Engineer - North Bay", "x@invite.cronofy.com");

        Assert.Equal("a", found[0].ListingKey);
        Assert.NotEqual("title", found[0].Match);
    }

    [Fact]
    public void A_one_word_title_is_too_vague_to_match_on()
    {
        var found = JobInterviewService.Candidates([Row("d", "Acme", "Engineer")], "", "Engineer", "x@calendly.com");

        Assert.Empty(found);
    }
}
