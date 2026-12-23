namespace Flexis.Domain.JobApplication;

/// <summary>
/// One job a feed run added to the sheet, kept for statistics (fetch history may be pruned after a few days):
/// which engine found it, the company, and its Greenhouse / Lever / Ashby board when the link is on one.
/// </summary>
public sealed class JobFetchAddedJob
{
    public const int MaxCompanyLength = 300;

    private JobFetchAddedJob()
    {
        Engine = string.Empty;
        Company = string.Empty;
        CompanyKey = string.Empty;
        BoardProvider = string.Empty;
        BoardToken = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid FeedId { get; private set; }

    public string Engine { get; private set; }

    public string Company { get; private set; }

    public string CompanyKey { get; private set; }

    /// <summary>"" when the link is not on Greenhouse, Lever or Ashby.</summary>
    public string BoardProvider { get; private set; }

    public string BoardToken { get; private set; }

    public DateTimeOffset AddedAt { get; private set; }

    public static JobFetchAddedJob Create(
        Guid userId,
        Guid feedId,
        string engine,
        string company,
        string companyKey,
        string boardProvider,
        string boardToken,
        DateTimeOffset addedAt) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        FeedId = feedId,
        Engine = engine,
        Company = Cut(company, MaxCompanyLength),
        CompanyKey = Cut(companyKey, MaxCompanyLength),
        BoardProvider = boardProvider,
        BoardToken = Cut(boardToken, 200),
        AddedAt = addedAt,
    };

    private static string Cut(string value, int max) => value.Length > max ? value[..max] : value;
}
