namespace Flexis.Domain.JobApplication;

/// <summary>
/// How one company board did for one feed: when the feed last read it, how many open jobs it had, and how many of
/// them fit the feed's preset (location, role, remote). Lets the user spot companies that stopped posting jobs
/// the feed wants (for example no Brazil-open roles) and remove them.
/// </summary>
public sealed class JobFetchBoardFeedStat
{
    private JobFetchBoardFeedStat()
    {
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid FeedId { get; private set; }

    public Guid BoardId { get; private set; }

    public DateTimeOffset FirstReadAt { get; private set; }

    public DateTimeOffset LastReadAt { get; private set; }

    public int Reads { get; private set; }

    /// <summary>Open jobs at the last read.</summary>
    public int LastOpen { get; private set; }

    /// <summary>Open jobs at the last read that fit the feed's preset, whatever their age.</summary>
    public int LastMatching { get; private set; }

    /// <summary>Of those, posted within the preset's "Posted within" window.</summary>
    public int LastFresh { get; private set; }

    /// <summary>Last read that found at least one fitting job.</summary>
    public DateTimeOffset? LastMatchedAt { get; private set; }

    /// <summary>Last read that found a fitting job posted within the window (actively posting).</summary>
    public DateTimeOffset? LastFreshAt { get; private set; }

    public static JobFetchBoardFeedStat Create(Guid userId, Guid feedId, Guid boardId, DateTimeOffset at) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        FeedId = feedId,
        BoardId = boardId,
        FirstReadAt = at,
        LastReadAt = at,
    };

    public void RecordRead(DateTimeOffset at, int open, int matching, int fresh)
    {
        LastReadAt = at;
        Reads++;
        LastOpen = open;
        LastMatching = matching;
        LastFresh = fresh;
        if (matching > 0)
        {
            LastMatchedAt = at;
        }

        if (fresh > 0)
        {
            LastFreshAt = at;
        }
    }

    /// <summary>A skipped read: the board only hires outside the feed's locations (known from another read).</summary>
    public void RecordOutOfRegion(DateTimeOffset at, int open)
    {
        LastReadAt = at;
        LastOpen = open;
        LastMatching = 0;
        LastFresh = 0;
    }
}
