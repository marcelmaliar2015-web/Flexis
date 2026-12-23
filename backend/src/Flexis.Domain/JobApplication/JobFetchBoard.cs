namespace Flexis.Domain.JobApplication;

/// <summary>
/// A company job board on an applicant tracking system without global search (Greenhouse, Lever, Ashby).
/// Discovered from links already in the user's sheets, or added by URL. Each run reads every enabled board.
/// </summary>
public sealed class JobFetchBoard
{
    public const string Greenhouse = "greenhouse";
    public const string Lever = "lever";
    public const string Ashby = "ashby";
    public static readonly string[] Providers = [Greenhouse, Lever, Ashby];

    /// <summary>Boards that answer "not found" this many runs in a row turn themselves off.</summary>
    public const int NotFoundLimit = 3;

    private JobFetchBoard()
    {
        Provider = string.Empty;
        Token = string.Empty;
        CompanyName = string.Empty;
        Origin = string.Empty;
        LastStatus = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Provider { get; private set; }

    public string Token { get; private set; }

    public string CompanyName { get; private set; }

    public const int MaxRegionsLength = 400;

    /// <summary>"discovered" (from the sheets), "learned" (from a run's jobs), "himalayas" (found via Himalayas) or "manual".</summary>
    public string Origin { get; private set; }

    public bool Enabled { get; private set; }

    public DateTimeOffset? LastCheckedAt { get; private set; }

    /// <summary>"" (never read), "ok", "not-found" or "error".</summary>
    public string LastStatus { get; private set; }

    public int LastJobCount { get; private set; }

    public int FailureCount { get; private set; }

    /// <summary>
    /// Where the board's remote jobs could be done from at the last read: ISO codes, "WW" (worldwide) and "?"
    /// (remote, no country named), comma-separated. Empty = no remote jobs (or never read).
    /// </summary>
    public string RemoteRegions { get; private set; } = string.Empty;

    public DateTimeOffset CreatedAt { get; private set; }

    public static JobFetchBoard Create(Guid userId, string provider, string token, string companyName, string origin)
    {
        return new JobFetchBoard
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Provider = provider,
            Token = token,
            CompanyName = companyName,
            Origin = origin,
            Enabled = true,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    public void SetEnabled(bool enabled)
    {
        Enabled = enabled;
        if (enabled)
        {
            FailureCount = 0;
        }
    }

    public void SetCompanyName(string companyName)
    {
        if (companyName.Length > 0)
        {
            CompanyName = companyName;
        }
    }

    public void SetRemoteRegions(string regions)
    {
        RemoteRegions = regions.Length > MaxRegionsLength ? regions[..MaxRegionsLength] : regions;
    }

    public void RecordRead(DateTimeOffset at, string status, int jobCount)
    {
        LastCheckedAt = at;
        LastStatus = status;
        if (status == "ok")
        {
            LastJobCount = jobCount;
            FailureCount = 0;
            return;
        }

        if (status == "not-found")
        {
            FailureCount++;
            LastJobCount = 0;
            if (FailureCount >= NotFoundLimit)
            {
                Enabled = false;
            }
        }
    }
}
