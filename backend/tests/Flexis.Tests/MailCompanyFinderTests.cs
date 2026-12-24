using Flexis.Application.MailCheck;
using Xunit;

namespace Flexis.Tests;

public sealed class MailCompanyFinderTests
{
    private static readonly MailCompanyFinder.SheetRow[] Rows =
    [
        new("Eaton", "Lead Power Systems Controls Engineer"),
        new("Suburban Propane", "Renewable Natural Gas (RNG) Controls Engineer"),
        new("The State Group", "Controls Engineer - North Bay"),
        new("Apple", "Software Engineer"),
    ];

    [Fact]
    public void Finds_the_company_named_in_a_scheduling_service_mail_body()
    {
        var found = MailCompanyFinder.Find(
            "Interview for Controls Engineer - North Bay",
            "Hi James, thanks for your interest in State Group. Please pick a time below. Powered by Cronofy.",
            "scheduling@invite.cronofy.com",
            "Controls Engineer - North Bay",
            Rows);

        Assert.Equal("The State Group", found);
    }

    [Fact]
    public void Finds_the_company_from_the_invitation_organizer_domain()
    {
        var found = MailCompanyFinder.Find("Interview", "Join with the link below.", "recruiter@thestategroup.com", "", Rows);

        Assert.Equal("The State Group", found);
    }

    [Fact]
    public void An_everyday_one_word_name_in_the_text_is_not_taken_for_the_company()
    {
        var found = MailCompanyFinder.Find("Interview", "Bring an apple and your resume.", null, "Controls Engineer", Rows);

        Assert.Equal(string.Empty, found);
    }

    [Fact]
    public void The_ai_company_is_kept_when_it_names_an_application()
    {
        var company = InterviewMailService.CheckCompany("Eaton", "", "Interview", new MailBodyRead("State Group", null), Rows);

        Assert.Equal("Eaton", company);
    }

    [Fact]
    public void The_scheduling_service_taken_for_the_company_is_replaced()
    {
        var company = InterviewMailService.CheckCompany(
            "Cronofy", "Controls Engineer - North Bay", "Interview for Controls Engineer - North Bay",
            new MailBodyRead("Thanks for applying to The State Group.", null), Rows);

        Assert.Equal("The State Group", company);
    }

    [Fact]
    public void A_mail_that_names_only_the_role_gets_the_one_company_with_that_exact_title()
    {
        var company = InterviewMailService.CheckCompany(
            "", "Controls Engineer - North Bay", "Interview for Controls Engineer - North Bay",
            new MailBodyRead("Here are the details of the interview. Location: Teams.", null), Rows);

        Assert.Equal("The State Group", company);
    }

    [Fact]
    public void Two_companies_with_the_same_title_are_not_guessed()
    {
        var company = MailCompanyFinder.ByExactTitle("Software Engineer", [.. Rows, new("Acme", "Software Engineer")]);

        Assert.Equal(string.Empty, company);
    }
}
