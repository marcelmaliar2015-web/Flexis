using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Flexis.Application.Automation;

public sealed class AutomationRunItem(Guid pipelineId, Guid profileId, string label, bool generateResumes)
{
    public Guid PipelineId { get; } = pipelineId;

    public Guid ProfileId { get; } = profileId;

    public string Label { get; } = label;

    public bool GenerateResumes { get; } = generateResumes;

    /// <summary><c>pending</c>, <c>updating</c>, <c>done</c>, <c>warning</c>, or <c>failed</c>.</summary>
    public string State { get; set; } = "pending";

    public string Message { get; set; } = string.Empty;

    public int Added { get; set; }

    public int ResumesQueued { get; set; }

    public AutomationRunItemDto ToDto() => new(PipelineId, Label, GenerateResumes, State, Message, Added, ResumesQueued);
}

public sealed class AutomationRun(Guid userId, string trigger, IReadOnlyList<AutomationRunItem> items)
{
    public Guid Id { get; } = Guid.NewGuid();

    public Guid UserId { get; } = userId;

    /// <summary><c>manual</c> or <c>schedule</c>.</summary>
    public string Trigger { get; } = trigger;

    public IReadOnlyList<AutomationRunItem> Items { get; } = items;

    public DateTimeOffset QueuedAt { get; } = DateTimeOffset.UtcNow;

    public DateTimeOffset? StartedAt { get; set; }

    public DateTimeOffset? FinishedAt { get; set; }

    public string Message { get; set; } = "Waiting to start";

    public string Outcome { get; set; } = string.Empty;

    public bool IsActive => FinishedAt is null;

    /// <summary>Signalled when the user stops the run.</summary>
    public CancellationTokenSource Cancellation { get; } = new();

    public bool StopRequested => Cancellation.IsCancellationRequested;

    public AutomationRunDto ToDto() => new(
        Id,
        Trigger,
        QueuedAt,
        StartedAt,
        FinishedAt,
        FinishedAt is not null ? "done" : StartedAt is not null ? "running" : "queued",
        Outcome,
        Message,
        StopRequested && FinishedAt is null,
        Items.Sum(item => item.Added),
        Items.Sum(item => item.ResumesQueued),
        Items.Select(item => item.ToDto()).ToArray());
}

/// <summary>
/// In-memory queue of pipeline automation runs: one active run per user, plus the last finished run
/// for display. Lost on restart; schedules simply run again when due.
/// </summary>
public sealed class AutomationRunRegistry
{
    private readonly Channel<Guid> _queue = Channel.CreateUnbounded<Guid>();
    private readonly ConcurrentDictionary<Guid, AutomationRun> _active = new();
    private readonly ConcurrentDictionary<Guid, AutomationRun> _last = new();

    public ChannelReader<Guid> Queue => _queue.Reader;

    public AutomationRun? TryQueue(Guid userId, string trigger, IReadOnlyList<AutomationRunItem> items)
    {
        var run = new AutomationRun(userId, trigger, items);
        if (!_active.TryAdd(userId, run))
        {
            return null;
        }

        _queue.Writer.TryWrite(userId);
        return run;
    }

    public AutomationRun? Active(Guid userId) => _active.TryGetValue(userId, out var run) ? run : null;

    public AutomationRun? Last(Guid userId) => _last.TryGetValue(userId, out var run) ? run : null;

    /// <summary>Asks the user's queued or running run to stop. False when there is none.</summary>
    public bool Cancel(Guid userId)
    {
        if (!_active.TryGetValue(userId, out var run))
        {
            return false;
        }

        run.Message = "Stopping…";
        try
        {
            run.Cancellation.Cancel();
        }
        catch (ObjectDisposedException)
        {
            // Finished meanwhile.
        }

        return true;
    }

    public void Complete(Guid userId)
    {
        if (_active.TryRemove(userId, out var run))
        {
            run.FinishedAt ??= DateTimeOffset.UtcNow;
            run.Cancellation.Dispose();
            _last[userId] = run;
        }
    }
}
