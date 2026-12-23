namespace Flexis.Domain.JobApplication;

/// <summary>
/// One finished fetch run or preview of a feed: what it read, added and filtered out, per engine.
/// Feeds Automation → Sources history and Statistics.
/// </summary>
public sealed class JobFetchRun
{
    private JobFetchRun()
    {
        FeedName = string.Empty;
        Trigger = string.Empty;
        Status = string.Empty;
        ReasonsJson = "{}";
        EnginesJson = "[]";
        SamplesJson = "[]";
        Message = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid? FeedId { get; private set; }

    public string FeedName { get; private set; }

    public DateTimeOffset StartedAt { get; private set; }

    public DateTimeOffset FinishedAt { get; private set; }

    /// <summary>"schedule", "manual" or "preview".</summary>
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

    /// <summary>Per-engine counts and notes, as JSON.</summary>
    public string EnginesJson { get; private set; }

    /// <summary>Preview only: sample accepted jobs, as JSON.</summary>
    public string SamplesJson { get; private set; }

    public string Message { get; private set; }

    public bool IsPreview => Trigger == "preview";

    public static JobFetchRun Create(
        Guid userId,
        Guid? feedId,
        string feedName,
        DateTimeOffset startedAt,
        DateTimeOffset finishedAt,
        string trigger,
        string status,
        int read,
        int added,
        int alreadyThere,
        int filtered,
        string reasonsJson,
        string enginesJson,
        string samplesJson,
        string message)
    {
        return new JobFetchRun
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            FeedId = feedId,
            FeedName = feedName,
            StartedAt = startedAt,
            FinishedAt = finishedAt,
            Trigger = trigger,
            Status = status,
            Read = read,
            Added = added,
            AlreadyThere = alreadyThere,
            Filtered = filtered,
            ReasonsJson = string.IsNullOrWhiteSpace(reasonsJson) ? "{}" : reasonsJson,
            EnginesJson = string.IsNullOrWhiteSpace(enginesJson) ? "[]" : enginesJson,
            SamplesJson = string.IsNullOrWhiteSpace(samplesJson) ? "[]" : samplesJson,
            Message = message.Length > 4000 ? message[..4000] : message,
        };
    }
}
