using Flexis.Application.JobApplication;
using Xunit;

namespace Flexis.Tests;

public sealed class MailSenderCompanyTests
{
    [Theory]
    [InlineData("talent@ecmc.org", "ecmc")]
    [InlineData("Jane Doe <jane@mail.ecmc.org>", "ecmc")]
    [InlineData("hr@acme.co.uk", "acme")]
    [InlineData("people@acme.com.br", "acme")]
    [InlineData("someone@gmail.com", "")]
    [InlineData("no-reply@us.greenhouse-mail.io", "")]
    [InlineData("no-reply@hire.lever.co", "")]
    [InlineData("calendar@myworkday.com", "")]
    [InlineData("not an address", "")]
    [InlineData(null, "")]
    public void Reads_the_employer_word_of_the_sender_domain(string? from, string expected) =>
        Assert.Equal(expected, MailSenderCompany.FromAddress(from));

    [Fact]
    public void Domain_word_matches_the_sheet_company()
    {
        Assert.Equal(CompanyMatchKind.Exact, ApplicationCompanyMatcher.Compare(MailSenderCompany.FromAddress("x@ecmc.org"), "ECMC"));
    }
}
