using Flexis.Domain.JobApplication;
using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Flexis.Application.JobApplication.Jobright;

/// <summary>
/// In-memory queue of jobright fetch runs, one per user at a time. The background worker reads
/// the queue; the API reads progress. Lost on restart (the schedule simply runs again later).
/// </summary>
public sealed class JobrightRunRegistry
{
    private readonly Channel<Guid> _queue = Channel.CreateUnbounded<Guid>();
    private readonly ConcurrentDictionary<Guid, JobrightRunProgress> _runs = new();

    public ChannelReader<Guid> Queue => _queue.Reader;

    public bool TryQueue(Guid userId, string trigger)
    {
        if (!_runs.TryAdd(userId, new JobrightRunProgress(trigger)))
        {
            return false;
        }

        _queue.Writer.TryWrite(userId);
        return true;
    }

    public JobrightRunProgress? Get(Guid userId)
    {
        return _runs.TryGetValue(userId, out var progress) ? progress : null;
    }

    public void Complete(Guid userId)
    {
        _runs.TryRemove(userId, out _);
    }
}

public sealed class JobrightRunProgress(string trigger)
{
    public DateTimeOffset QueuedAt { get; } = DateTimeOffset.UtcNow;

    public string Trigger { get; } = trigger;

    public string Message { get; set; } = "Waiting to start";

    /// <summary>How many new jobs this run may add (New jobs per run, plus any catch-up).</summary>
    public int Target { get; set; } = JobrightConnection.DefaultNewJobs;

    public int Read { get; set; }

    public int Added { get; set; }

    public int Skipped { get; set; }

    /// <summary>Jobs already written to the sheet during this run (runs save in batches).</summary>
    public int Saved { get; set; }

    public int Filtered { get; private set; }

    /// <summary>Jobs skipped because an earlier run already checked them (fetch history).</summary>
    public int Checked { get; set; }

    /// <summary>Extra line for the run summary, such as why paging stopped.</summary>
    public string? Note { get; set; }

    private readonly Dictionary<JobrightFilterReason, int> _reasons = [];

    public void Reject(JobrightFilterReason reason)
    {
        Filtered++;
        _reasons[reason] = _reasons.GetValueOrDefault(reason) + 1;
    }

    /// <summary>Filter-reason label → count, for the fetch-run history.</summary>
    public IReadOnlyDictionary<string, int> ReasonCounts() =>
        _reasons.ToDictionary(item => JobrightJobFilter.Label(item.Key), item => item.Value, StringComparer.Ordinal);

    /// <summary>"not remote 12, posted too long ago 30" — largest first.</summary>
    public string ReasonSummary()
    {
        return string.Join(", ", _reasons
            .OrderByDescending(item => item.Value)
            .Select(item => $"{JobrightJobFilter.Label(item.Key)} {item.Value}"));
    }

    public JobrightRunProgressDto ToDto() => new(QueuedAt, Trigger, Message, Read, Added, Skipped, Filtered, Checked);
}
