namespace Flexis.Domain.JobApplication;

/// <summary>A jobright job a fetch run already checked, so later runs skip it (fetch history).</summary>
public sealed class JobrightSeenJob
{
    private JobrightSeenJob()
    {
        JobId = string.Empty;
    }

    public Guid UserId { get; private set; }

    public string JobId { get; private set; }

    public DateTimeOffset SeenAt { get; private set; }

    public static JobrightSeenJob Create(Guid userId, string jobId, DateTimeOffset seenAt)
    {
        return new JobrightSeenJob { UserId = userId, JobId = jobId, SeenAt = seenAt };
    }
}
