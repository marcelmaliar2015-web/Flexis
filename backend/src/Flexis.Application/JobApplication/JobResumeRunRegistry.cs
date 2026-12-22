using System.Collections.Concurrent;
using System.Threading.Channels;

namespace Flexis.Application.JobApplication;

/// <summary>One queued listing inside a resume generation run.</summary>
public sealed class JobResumeRunItem
{
    public JobResumeRunItem(int rowNumber, string listingKey, string companyName, string position, string link, string jd)
    {
        RowNumber = rowNumber;
        ListingKey = listingKey;
        CompanyName = companyName;
        Position = position;
        Link = link;
        Jd = jd;
        State = "queued";
    }

    public int RowNumber { get; }

    public string ListingKey { get; }

    public string CompanyName { get; }

    public string Position { get; }

    public string Link { get; }

    public string Jd { get; }

    public string State { get; set; }

    public string? Url { get; set; }

    public string? Error { get; set; }

    private readonly object _stepSync = new();
    private readonly List<JobResumeRunStep> _steps = [];

    public DateTimeOffset? StartedAt { get; private set; }

    public DateTimeOffset? FinishedAt { get; private set; }

    /// <summary>Puts the item back in the queue (a restart interrupted it before it finished).</summary>
    public void Requeue()
    {
        lock (_stepSync)
        {
            _steps.Clear();
            StartedAt = null;
            FinishedAt = null;
        }

        State = "queued";
        Url = null;
        Error = null;
    }

    /// <summary>Sets an item finished outside this process's steps (recovery found its generation row).</summary>
    public void MarkFinished(string state, string? url, string? error, DateTimeOffset? finishedAt)
    {
        lock (_stepSync)
        {
            FinishedAt = finishedAt ?? DateTimeOffset.UtcNow;
        }

        State = state;
        Url = url;
        Error = error;
    }

    public JobResumeRunItemRecord ToRecord(int ordinal) =>
        new(ordinal, RowNumber, ListingKey, CompanyName, Position, Link, Jd, State, Url, Error, StartedAt, FinishedAt);

    public static JobResumeRunItem FromRecord(JobResumeRunItemRecord record)
    {
        var item = new JobResumeRunItem(
            record.RowNumber,
            record.ListingKey,
            record.CompanyName,
            record.Position,
            record.Link,
            record.Jd)
        {
            State = record.State,
            Url = record.Url,
            Error = record.Error
        };
        item.StartedAt = record.StartedAt;
        item.FinishedAt = record.FinishedAt;
        return item;
    }

    /// <summary>Lays out the steps of this item when it starts; all pending.</summary>
    public void Begin(IEnumerable<(string Key, string Label)> plan)
    {
        lock (_stepSync)
        {
            _steps.Clear();
            _steps.AddRange(plan.Select(step => new JobResumeRunStep(step.Key, step.Label)));
            StartedAt = DateTimeOffset.UtcNow;
            FinishedAt = null;
        }
    }

    /// <summary>Marks a step running; a step still running before it is marked done.</summary>
    public void StartStep(string key)
    {
        lock (_stepSync)
        {
            var now = DateTimeOffset.UtcNow;
            foreach (var running in _steps.Where(step => step.State == "running"))
            {
                running.State = "done";
                running.FinishedAt = now;
            }

            var target = _steps.FirstOrDefault(step => step.Key == key);
            if (target is not null)
            {
                target.State = "running";
                target.StartedAt = now;
            }
        }
    }

    public void CompleteStep(string key, string? detail = null)
    {
        lock (_stepSync)
        {
            var target = _steps.FirstOrDefault(step => step.Key == key);
            if (target is null)
            {
                return;
            }

            target.State = "done";
            target.StartedAt ??= DateTimeOffset.UtcNow;
            target.FinishedAt = DateTimeOffset.UtcNow;
            target.Detail = detail ?? target.Detail;
        }
    }

    /// <summary>Ends the item: the running step fails (or is skipped on cancel) and pending steps are skipped.</summary>
    public void Finish(bool succeeded, string? failure = null, bool cancelled = false)
    {
        lock (_stepSync)
        {
            var now = DateTimeOffset.UtcNow;
            foreach (var step in _steps)
            {
                if (step.State == "running")
                {
                    step.State = succeeded ? "done" : cancelled ? "skipped" : "failed";
                    step.FinishedAt = now;
                    if (!succeeded && !cancelled && failure is not null)
                    {
                        step.Detail = failure;
                    }
                }
                else if (step.State == "pending")
                {
                    step.State = "skipped";
                }
            }

            FinishedAt = now;
        }
    }

    public IReadOnlyList<JobResumeRunStepDto> StepsSnapshot()
    {
        lock (_stepSync)
        {
            return _steps
                .Select(step => new JobResumeRunStepDto(step.Key, step.Label, step.State, step.StartedAt, step.FinishedAt, step.Detail))
                .ToArray();
        }
    }
}

/// <summary>One step of a run item. <c>State</c>: pending, running, done, failed, or skipped.</summary>
public sealed class JobResumeRunStep(string key, string label)
{
    public string Key { get; } = key;

    public string Label { get; } = label;

    public string State { get; set; } = "pending";

    public DateTimeOffset? StartedAt { get; set; }

    public DateTimeOffset? FinishedAt { get; set; }

    public string? Detail { get; set; }
}

/// <summary>In-memory state of one resume generation run. Mutated only by the worker; read under <see cref="Sync"/>.</summary>
public sealed class JobResumeRun
{
    public JobResumeRun(
        Guid userId,
        Guid profileId,
        string profileTitle,
        string provider,
        string model,
        IReadOnlyList<JobResumeRunItem> items)
        : this(Guid.NewGuid(), userId, profileId, profileTitle, provider, model, items, DateTimeOffset.UtcNow, "running", null)
    {
    }

    private JobResumeRun(
        Guid runId,
        Guid userId,
        Guid profileId,
        string profileTitle,
        string provider,
        string model,
        IReadOnlyList<JobResumeRunItem> items,
        DateTimeOffset startedAt,
        string state,
        DateTimeOffset? finishedAt)
    {
        RunId = runId;
        UserId = userId;
        ProfileId = profileId;
        ProfileTitle = profileTitle;
        Provider = provider;
        Model = model;
        Items = items;
        StartedAt = startedAt;
        State = state;
        FinishedAt = finishedAt;
    }

    /// <summary>Rebuilds a run from its stored row (status of a run this process doesn't hold, or recovery).</summary>
    public static JobResumeRun FromRecord(JobResumeRunRecord record) =>
        new(
            record.RunId,
            record.UserId,
            record.ProfileId,
            record.ProfileTitle,
            record.Provider,
            record.Model,
            record.Items.OrderBy(item => item.Ordinal).Select(JobResumeRunItem.FromRecord).ToArray(),
            record.StartedAt,
            record.State,
            record.FinishedAt)
        {
            LastError = record.LastError
        };

    /// <summary>Last item error of the run (stored for ops; not part of the API).</summary>
    public string? LastError { get; set; }

    /// <summary>Snapshot for storage, taken under <see cref="Sync"/>.</summary>
    public JobResumeRunRecord ToRecord()
    {
        lock (Sync)
        {
            return new JobResumeRunRecord(
                RunId,
                UserId,
                ProfileId,
                ProfileTitle,
                Provider,
                Model,
                State,
                StartedAt,
                FinishedAt,
                LastError,
                Items.Select((item, index) => item.ToRecord(index)).ToArray());
        }
    }

    public object Sync { get; } = new();

    public Guid RunId { get; }

    public Guid UserId { get; }

    public Guid ProfileId { get; }

    public string ProfileTitle { get; }

    public string Provider { get; }

    public string Model { get; }

    public IReadOnlyList<JobResumeRunItem> Items { get; }

    public DateTimeOffset StartedAt { get; }

    public DateTimeOffset? FinishedAt { get; set; }

    public string State { get; set; }

    public CancellationTokenSource Cancellation { get; } = new();

    public bool IsActive => State == "running";

    public JobResumeRunDto ToDto()
    {
        lock (Sync)
        {
            var items = Items
                .Select(item => new JobResumeRunItemDto(
                    item.ListingKey,
                    item.RowNumber,
                    item.CompanyName,
                    item.Position,
                    item.State,
                    item.Url,
                    item.Error,
                    item.StartedAt,
                    item.FinishedAt,
                    item.StepsSnapshot()))
                .ToArray();
            return new JobResumeRunDto(
                RunId,
                ProfileId,
                ProfileTitle,
                State,
                items.Length,
                items.Count(item => item.State is "succeeded" or "failed" or "skipped"),
                items.Count(item => item.State == "succeeded"),
                items.Count(item => item.State == "failed"),
                Provider,
                Model,
                StartedAt,
                FinishedAt,
                items);
        }
    }
}

/// <summary>
/// Tracks resume generation runs (one active run per profile) and queues them for the background worker.
/// The process's runs live here; every run is also stored in job_resume_runs (see <see cref="JobResumeRunTracker"/>),
/// so a restart resumes unfinished runs (<see cref="JobResumeRunRecovery"/>) and status falls back to the database.
/// </summary>
public sealed class JobResumeRunRegistry
{
    public static readonly TimeSpan FinishedRetention = TimeSpan.FromMinutes(30);

    private readonly ConcurrentDictionary<Guid, JobResumeRun> _runs = new();
    private readonly Channel<Guid> _queue = Channel.CreateUnbounded<Guid>();
    private readonly object _startLock = new();

    public ChannelReader<Guid> Queue => _queue.Reader;

    /// <summary>Registers and queues a new run.</summary>
    public JobResumeRun Start(JobResumeRun run)
    {
        Register(run);
        Enqueue(run.RunId);
        return run;
    }

    /// <summary>Registers a run without queueing it; throws when the profile already has an active run.</summary>
    public void Register(JobResumeRun run)
    {
        lock (_startLock)
        {
            Prune();
            if (_runs.Values.Any(existing => existing.ProfileId == run.ProfileId && existing.IsActive && existing.RunId != run.RunId))
            {
                throw new Common.ConflictException("Resumes are already being generated for this profile. Wait for that run or cancel it.");
            }

            _runs[run.RunId] = run;
        }
    }

    public void Enqueue(Guid runId) => _queue.Writer.TryWrite(runId);

    /// <summary>Forgets a run that was registered but could not be stored.</summary>
    public void Remove(Guid runId)
    {
        if (_runs.TryRemove(runId, out var run))
        {
            run.Cancellation.Dispose();
        }
    }

    public JobResumeRun? Get(Guid runId) => _runs.TryGetValue(runId, out var run) ? run : null;

    public IReadOnlyList<JobResumeRun> ListForUser(Guid userId)
    {
        Prune();
        return _runs.Values
            .Where(run => run.UserId == userId)
            .OrderByDescending(run => run.StartedAt)
            .ToList();
    }

    public JobResumeRun? ActiveForProfile(Guid userId, Guid profileId)
    {
        return _runs.Values.FirstOrDefault(run => run.UserId == userId && run.ProfileId == profileId && run.IsActive);
    }

    /// <summary>Runs this process is generating right now (or has queued).</summary>
    public int ActiveCount => _runs.Values.Count(run => run.IsActive);

    private void Prune()
    {
        var cutoff = DateTimeOffset.UtcNow - FinishedRetention;
        foreach (var run in _runs.Values)
        {
            if (!run.IsActive && run.FinishedAt is { } finished && finished < cutoff)
            {
                _runs.TryRemove(run.RunId, out _);
                run.Cancellation.Dispose();
            }
        }
    }
}

/// <summary>Stored form of a run (table job_resume_runs). <c>State</c>: running, completed, or cancelled.</summary>
public sealed record JobResumeRunRecord(
    Guid RunId,
    Guid UserId,
    Guid ProfileId,
    string ProfileTitle,
    string Provider,
    string Model,
    string State,
    DateTimeOffset StartedAt,
    DateTimeOffset? FinishedAt,
    string? LastError,
    IReadOnlyList<JobResumeRunItemRecord> Items);

/// <summary>Stored form of a run item (table job_resume_run_items). <c>State</c> as <see cref="JobResumeRunItemDto"/>.</summary>
public sealed record JobResumeRunItemRecord(
    int Ordinal,
    int RowNumber,
    string ListingKey,
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string State,
    string? Url,
    string? Error,
    DateTimeOffset? StartedAt,
    DateTimeOffset? FinishedAt);
