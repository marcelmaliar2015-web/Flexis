using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>A queued run; <see cref="Progress"/> is this run's own progress, so a stale request never runs a newer one.</summary>
public sealed record FetchRunRequest(Guid UserId, Guid FeedId, FetchRunProgress Progress);

/// <summary>
/// In-memory queue of feed runs (one per feed at a time). The background worker runs them one after another;
/// the API reads progress. Lost on restart (schedules simply run again later).
/// </summary>
public sealed class FetchRunRegistry
{
    private readonly Channel<FetchRunRequest> _queue = Channel.CreateUnbounded<FetchRunRequest>();
    private readonly ConcurrentDictionary<Guid, FetchRunProgress> _runs = new();

    public ChannelReader<FetchRunRequest> Queue => _queue.Reader;

    public bool TryQueue(Guid userId, Guid feedId, string trigger)
    {
        var progress = new FetchRunProgress(userId, trigger);
        if (!_runs.TryAdd(feedId, progress))
        {
            return false;
        }

        _queue.Writer.TryWrite(new FetchRunRequest(userId, feedId, progress));
        return true;
    }

    public FetchRunProgress? Get(Guid feedId) => _runs.TryGetValue(feedId, out var progress) ? progress : null;

    public bool AnyFor(Guid userId) => _runs.Values.Any(run => run.UserId == userId);

    /// <summary>Asks a queued or running feed run to stop. False when the feed has no run.</summary>
    public bool Cancel(Guid userId, Guid feedId)
    {
        if (!_runs.TryGetValue(feedId, out var progress) || progress.UserId != userId)
        {
            return false;
        }

        lock (progress)
        {
            progress.RequestStop();
            if (!progress.Started)
            {
                // Still waiting behind another feed's run: drop it now instead of when the worker reaches it.
                _runs.TryRemove(new KeyValuePair<Guid, FetchRunProgress>(feedId, progress));
            }
        }

        return true;
    }

    /// <summary>Called by the worker when it picks the run up. False when the run was stopped while queued.</summary>
    public bool TryStart(FetchRunRequest request)
    {
        lock (request.Progress)
        {
            if (request.Progress.StopRequested)
            {
                return false;
            }

            request.Progress.Started = true;
            return true;
        }
    }

    public void Complete(FetchRunRequest request)
    {
        // Only this run's entry: a newer run of the same feed may already be queued.
        _runs.TryRemove(new KeyValuePair<Guid, FetchRunProgress>(request.FeedId, request.Progress));
        request.Progress.Cancellation.Dispose();
    }
}

/// <summary>Live progress of one run, per engine.</summary>
public sealed class FetchRunProgress(Guid userId, string trigger)
{
    private readonly Dictionary<FetchFilterReason, int> _reasons = [];
    private readonly List<FetchEngineProgress> _engines = [];
    private readonly object _gate = new();

    public Guid UserId { get; } = userId;

    public DateTimeOffset QueuedAt { get; } = DateTimeOffset.UtcNow;

    public string Trigger { get; } = trigger;

    public bool IsPreview => Trigger == "preview";

    /// <summary>Signalled when the user stops the run.</summary>
    public CancellationTokenSource Cancellation { get; } = new();

    public bool StopRequested => Cancellation.IsCancellationRequested;

    /// <summary>The worker has started this run (false while it waits in the queue).</summary>
    public bool Started { get; set; }

    public void RequestStop()
    {
        Message = "Stopping…";
        try
        {
            Cancellation.Cancel();
        }
        catch (ObjectDisposedException)
        {
            // Finished meanwhile.
        }
    }

    public string Message { get; set; } = "Waiting to start";

    public int Target { get; set; }

    public int Read { get; set; }

    public int Added { get; set; }

    public int Skipped { get; set; }

    public int Saved { get; set; }

    public int Filtered { get; private set; }

    /// <summary>Jobs an earlier run added (row since removed), so not added back.</summary>
    public int Checked { get; set; }

    public string? CurrentEngine { get; set; }

    public IReadOnlyList<FetchEngineProgress> Engines
    {
        get
        {
            lock (_gate)
            {
                return _engines.ToArray();
            }
        }
    }

    public FetchEngineProgress AddEngine(string engine)
    {
        var progress = new FetchEngineProgress(engine);
        lock (_gate)
        {
            _engines.Add(progress);
        }

        return progress;
    }

    public void Reject(FetchEngineProgress engine, FetchFilterReason reason)
    {
        Filtered++;
        engine.Filtered++;
        lock (_gate)
        {
            _reasons[reason] = _reasons.GetValueOrDefault(reason) + 1;
        }
    }

    public IReadOnlyDictionary<string, int> ReasonCounts()
    {
        lock (_gate)
        {
            return _reasons.ToDictionary(item => FetchJobFilter.Label(item.Key), item => item.Value, StringComparer.Ordinal);
        }
    }

    /// <summary>"not remote 12, posted too long ago 30" — largest first.</summary>
    public string ReasonSummary()
    {
        lock (_gate)
        {
            return string.Join(", ", _reasons
                .OrderByDescending(item => item.Value)
                .Select(item => $"{FetchJobFilter.Label(item.Key)} {item.Value}"));
        }
    }

    public FetchRunProgressDto ToDto() => new(
        QueuedAt,
        StopRequested,
        Trigger,
        Message,
        Target,
        Read,
        Added,
        Skipped,
        Filtered,
        Checked,
        CurrentEngine,
        Engines.Select(engine => engine.ToDto()).ToArray());
}

/// <summary>One engine's part of a run.</summary>
public sealed class FetchEngineProgress(string engine)
{
    public string Engine { get; } = engine;

    /// <summary>"waiting", "running", "ok", "skipped", "failed", "expired" or "limited".</summary>
    public string Status { get; set; } = "waiting";

    public string Note { get; set; } = string.Empty;

    public int Read { get; set; }

    public int Added { get; set; }

    public int Skipped { get; set; }

    public int Filtered { get; set; }

    public int Checked { get; set; }

    public void AddNote(string note)
    {
        Note = Note.Length == 0 ? note : $"{Note} {note}";
    }

    public FetchEngineProgressDto ToDto() => new(Engine, Status, Note, Read, Added, Skipped, Filtered, Checked);
}
