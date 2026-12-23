namespace Flexis.Application.JobApplication.Fetch;

/// <summary>One job from any engine, normalized for the run pipeline and shaped for a source row.</summary>
/// <param name="Engine">Engine key ("jobright", "himalayas", "greenhouse", "lever", "ashby").</param>
/// <param name="ExternalId">The provider's job id; with the engine it forms the history key.</param>
public sealed record FetchedJob(
    string Engine,
    string ExternalId,
    string Company,
    string Position,
    string Link,
    string Jd,
    FetchedJobFacts Facts)
{
    public string HistoryKey => $"{Engine}:{ExternalId}";
}

/// <summary>Facts the preset filters look at.</summary>
/// <param name="Location">Null when the engine does not report location (jobright: its own filter decides).</param>
/// <param name="Language">ISO 639-1 code when the provider states it, else null.</param>
public sealed record FetchedJobFacts(
    bool IsRemote,
    DateTimeOffset? PublishedAt,
    IReadOnlyList<string> Tags,
    bool ClearanceRequired,
    bool CitizenOnly,
    bool WorkAuthRequired,
    bool NoSponsorship = false,
    FetchLocation? Location = null,
    string? Language = null)
{
    public static readonly FetchedJobFacts Empty = new(false, null, [], false, false, false);
}

/// <summary>Where a job may be done from: ISO country codes, or open worldwide. Empty and not worldwide = unspecified.</summary>
public sealed record FetchLocation(IReadOnlySet<string> Countries, bool Worldwide, string Text)
{
    public static FetchLocation Unspecified(string text = "") => new(new HashSet<string>(), false, text);
}
