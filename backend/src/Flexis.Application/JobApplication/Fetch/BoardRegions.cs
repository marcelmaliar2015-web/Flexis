namespace Flexis.Application.JobApplication.Fetch;

/// <summary>
/// Where a company board's remote jobs can be done from, kept on the board after each read, so feeds can skip
/// companies that only hire elsewhere (re-checked once a day in case that changes).
/// </summary>
public static class BoardRegions
{
    public const string Worldwide = "WW";
    public const string Unspecified = "?";

    /// <summary>Re-read boards that only hire outside the feed's locations at most this often.</summary>
    public static readonly TimeSpan OutOfRegionRecheck = TimeSpan.FromHours(24);

    /// <summary>Re-read boards with no open jobs at most this often.</summary>
    public static readonly TimeSpan EmptyRecheck = TimeSpan.FromHours(12);

    /// <summary>"BR,MX,US,WW" from the remote jobs of one read (sorted, distinct).</summary>
    public static string Summarize(IEnumerable<FetchedJob> jobs)
    {
        var codes = new SortedSet<string>(StringComparer.Ordinal);
        foreach (var job in jobs.Where(job => job.Facts.IsRemote))
        {
            var location = job.Facts.Location;
            if (location is null || (location.Countries.Count == 0 && !location.Worldwide))
            {
                codes.Add(Unspecified);
            }
            else if (location.Worldwide)
            {
                codes.Add(Worldwide);
            }
            else
            {
                codes.UnionWith(location.Countries);
            }
        }

        return string.Join(',', codes);
    }

    public static IReadOnlyList<string> Parse(string? regions) =>
        (regions ?? string.Empty).Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

    /// <summary>Why a feed run may skip this board now, or null to read it.</summary>
    public static string? SkipReason(
        DateTimeOffset? lastCheckedAt,
        string lastStatus,
        int lastJobCount,
        string remoteRegions,
        FetchJobFilter filter,
        DateTimeOffset now)
    {
        if (lastCheckedAt is not { } checkedAt || lastStatus != "ok")
        {
            return null;
        }

        if (lastJobCount == 0)
        {
            return now - checkedAt < EmptyRecheck ? "empty" : null;
        }

        return !filter.MayHaveJobsIn(Parse(remoteRegions)) && now - checkedAt < OutOfRegionRecheck ? "elsewhere" : null;
    }
}
