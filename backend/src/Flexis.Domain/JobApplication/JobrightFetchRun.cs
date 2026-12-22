namespace Flexis.Domain.JobApplication;

/// <summary>
/// One finished jobright fetch run: what it read, added and filtered out. Feeds Statistics → jobright.
/// Runs from before this table existed were backfilled from the activity log (start = finish time there).
/// </summary>
public sealed class JobrightFetchRun
{
    private JobrightFetchRun()
    {
        Trigger = string.Empty;
        Status = string.Empty;
        ReasonsJson = "{}";
        Message = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public DateTimeOffset StartedAt { get; private set; }

    public DateTimeOffset FinishedAt { get; private set; }

    /// <summary>"schedule" or "manual".</summary>
    public string Trigger { get; private set; }

    /// <summary>"ok", "partial", "failed" or "expired".</summary>
    public string Status { get; private set; }

    public int Read { get; private set; }

    public int Added { get; private set; }

    /// <summary>Jobs already on the target tab.</summary>
    public int AlreadyThere { get; private set; }

    public int Filtered { get; private set; }

    /// <summary>Filter-reason label → count, as JSON.</summary>
    public string ReasonsJson { get; private set; }

    public string Message { get; private set; }

    public static JobrightFetchRun Create(
        Guid userId,
        DateTimeOffset startedAt,
        DateTimeOffset finishedAt,
        string trigger,
        string status,
        int read,
        int added,
        int alreadyThere,
        int filtered,
        string reasonsJson,
        string message)
    {
        return new JobrightFetchRun
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            StartedAt = startedAt,
            FinishedAt = finishedAt,
            Trigger = trigger,
            Status = status,
            Read = read,
            Added = added,
            AlreadyThere = alreadyThere,
            Filtered = filtered,
            ReasonsJson = string.IsNullOrWhiteSpace(reasonsJson) ? "{}" : reasonsJson,
            Message = message.Length > 4000 ? message[..4000] : message,
        };
    }
}
