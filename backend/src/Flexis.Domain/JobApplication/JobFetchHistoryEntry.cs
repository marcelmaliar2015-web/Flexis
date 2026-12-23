namespace Flexis.Domain.JobApplication;

/// <summary>
/// Fetch history: one key of a job a feed added ("jobright:123", "greenhouse:456", or a normalized link), so a
/// deleted row is not added back. Kept per feed.
/// </summary>
public sealed class JobFetchHistoryEntry
{
    public const int MaxKeyLength = 300;

    private JobFetchHistoryEntry()
    {
        Key = string.Empty;
    }

    public Guid UserId { get; private set; }

    public Guid FeedId { get; private set; }

    public string Key { get; private set; }

    public DateTimeOffset SeenAt { get; private set; }

    public static JobFetchHistoryEntry Create(Guid userId, Guid feedId, string key, DateTimeOffset seenAt)
    {
        return new JobFetchHistoryEntry
        {
            UserId = userId,
            FeedId = feedId,
            Key = key.Length > MaxKeyLength ? key[..MaxKeyLength] : key,
            SeenAt = seenAt
        };
    }
}
