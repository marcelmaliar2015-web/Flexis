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
    {
        RunId = Guid.NewGuid();
        UserId = userId;
        ProfileId = profileId;
        ProfileTitle = profileTitle;
        Provider = provider;
        Model = model;
        Items = items;
        StartedAt = DateTimeOffset.UtcNow;
        State = "running";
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
/// Runs live in memory: an API restart cancels unfinished runs, while finished resumes are already in Drive and the sheet.
/// </summary>
public sealed class JobResumeRunRegistry
{
    private static readonly TimeSpan FinishedRetention = TimeSpan.FromMinutes(30);

    private readonly ConcurrentDictionary<Guid, JobResumeRun> _runs = new();
    private readonly Channel<Guid> _queue = Channel.CreateUnbounded<Guid>();
    private readonly object _startLock = new();

    public ChannelReader<Guid> Queue => _queue.Reader;

    public JobResumeRun Start(JobResumeRun run)
    {
        lock (_startLock)
        {
            Prune();
            if (_runs.Values.Any(existing => existing.ProfileId == run.ProfileId && existing.IsActive))
            {
                throw new Common.ConflictException("Resumes are already being generated for this profile. Wait for that run or cancel it.");
            }

            _runs[run.RunId] = run;
        }

        _queue.Writer.TryWrite(run.RunId);
        return run;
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
