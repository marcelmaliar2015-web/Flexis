using Flexis.Application.Common;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>Outcome of one generation attempt of a run (a job_resume_generations row with the run's id).</summary>
public sealed record JobResumeRunGenerationOutcome(string ListingKey, bool Succeeded, string Url, string Error, DateTimeOffset CreatedAt);

/// <summary>
/// Stores resume generation runs (tables job_resume_runs and job_resume_run_items) so they survive a restart.
/// Run states: running, completed, cancelled. Item states: queued, running, succeeded, failed, skipped.
/// </summary>
public interface IJobResumeRunStore
{
    Task InsertAsync(JobResumeRunRecord run, CancellationToken cancellationToken);

    /// <summary>Writes the run's state and counters, and the given items (all items when <paramref name="ordinals"/> is null).</summary>
    Task UpdateAsync(JobResumeRunRecord run, IReadOnlyCollection<int>? ordinals, CancellationToken cancellationToken);

    Task<JobResumeRunRecord?> GetAsync(Guid runId, CancellationToken cancellationToken);

    /// <summary>Runs still in state running, oldest first.</summary>
    Task<IReadOnlyList<JobResumeRunRecord>> ListUnfinishedAsync(CancellationToken cancellationToken);

    /// <summary>A group's runs that are unfinished or finished after <paramref name="finishedSince"/>.</summary>
    Task<IReadOnlyList<JobResumeRunRecord>> ListForUserAsync(Guid userId, DateTimeOffset finishedSince, CancellationToken cancellationToken);

    Task<JobResumeRunRecord?> GetUnfinishedForProfileAsync(Guid userId, Guid profileId, CancellationToken cancellationToken);

    /// <summary>Generation rows written by a run (idempotency check of recovery).</summary>
    Task<IReadOnlyList<JobResumeRunGenerationOutcome>> ListGenerationOutcomesAsync(Guid runId, CancellationToken cancellationToken);

    /// <summary>Deletes finished runs that finished before <paramref name="finishedBefore"/>; returns how many.</summary>
    Task<int> PruneAsync(DateTimeOffset finishedBefore, CancellationToken cancellationToken);
}

/// <summary>
/// Writes a run's progress to <see cref="IJobResumeRunStore"/> as it happens. Creating a run must succeed; progress
/// writes are best effort (a failed write is logged and the run goes on; recovery then reconciles the item with its
/// generation row).
/// </summary>
public sealed class JobResumeRunTracker
{
    /// <summary>Finished runs are kept this long, then pruned.</summary>
    public static readonly TimeSpan Retention = TimeSpan.FromDays(7);

    private readonly IJobResumeRunStore _store;
    private readonly ILogger<JobResumeRunTracker> _logger;

    public JobResumeRunTracker(IJobResumeRunStore store, ILogger<JobResumeRunTracker> logger)
    {
        _store = store;
        _logger = logger;
    }

    public Task CreateAsync(JobResumeRun run, CancellationToken cancellationToken) =>
        _store.InsertAsync(run.ToRecord(), cancellationToken);

    public Task ItemChangedAsync(JobResumeRun run, JobResumeRunItem item) =>
        SaveAsync(run, [OrdinalOf(run, item)]);

    /// <summary>Writes the run and every item (bulk changes: limit reached, failure of the rest, run end).</summary>
    public Task RunChangedAsync(JobResumeRun run) => SaveAsync(run, null);

    /// <summary>
    /// The host is stopping mid-run: the item in flight goes back to the queue and the run stays running, so the next
    /// start resumes it. Only the stored copy changes; this process is going away.
    /// </summary>
    public async Task InterruptedAsync(JobResumeRun run)
    {
        var record = run.ToRecord();
        var items = record.Items
            .Select(item => item.State == "running"
                ? item with { State = "queued", Url = null, Error = null, StartedAt = null, FinishedAt = null }
                : item)
            .ToArray();
        await SaveRecordAsync(record with { State = "running", FinishedAt = null, Items = items }, null);
    }

    public async Task<int> PruneAsync(CancellationToken cancellationToken)
    {
        try
        {
            return await _store.PruneAsync(DateTimeOffset.UtcNow - Retention, cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogWarning(exception, "Could not prune finished resume runs");
            return 0;
        }
    }

    private Task SaveAsync(JobResumeRun run, IReadOnlyCollection<int>? ordinals) => SaveRecordAsync(run.ToRecord(), ordinals);

    private async Task SaveRecordAsync(JobResumeRunRecord record, IReadOnlyCollection<int>? ordinals)
    {
        try
        {
            await _store.UpdateAsync(record, ordinals, CancellationToken.None);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Could not store resume run progress run={RunId}", record.RunId);
        }
    }

    private static int OrdinalOf(JobResumeRun run, JobResumeRunItem item)
    {
        for (var index = 0; index < run.Items.Count; index++)
        {
            if (ReferenceEquals(run.Items[index], item))
            {
                return index;
            }
        }

        throw new InvalidOperationException("The item is not part of the run.");
    }
}

public static class JobResumeRunStates
{
    public const string CancelledError = "Cancelled.";

    /// <summary>
    /// Ends the run in memory: queued or running items are skipped, the run is cancelled (user cancel) or completed.
    /// </summary>
    public static void Finish(JobResumeRun run, bool cancelled)
    {
        lock (run.Sync)
        {
            foreach (var item in run.Items.Where(item => item.State is "queued" or "running"))
            {
                item.State = "skipped";
                item.Error ??= CancelledError;
            }

            run.State = cancelled ? "cancelled" : "completed";
            run.FinishedAt = DateTimeOffset.UtcNow;
        }
    }

    /// <summary>
    /// Brings items that were not finished when the process stopped in line with the generation rows the run wrote:
    /// a row for the listing means the item finished (succeeded or failed as the row says); no row means it runs again.
    /// Returns the ordinals of the items that changed.
    /// </summary>
    public static IReadOnlyList<int> Reconcile(JobResumeRun run, IReadOnlyList<JobResumeRunGenerationOutcome> outcomes)
    {
        var latest = outcomes
            .GroupBy(outcome => outcome.ListingKey, StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.MaxBy(outcome => outcome.CreatedAt)!, StringComparer.Ordinal);
        var changed = new List<int>();
        lock (run.Sync)
        {
            for (var index = 0; index < run.Items.Count; index++)
            {
                var item = run.Items[index];
                if (item.State is not ("queued" or "running"))
                {
                    continue;
                }

                if (latest.TryGetValue(item.ListingKey, out var outcome))
                {
                    item.MarkFinished(
                        outcome.Succeeded ? "succeeded" : "failed",
                        outcome.Succeeded && outcome.Url.Length > 0 ? outcome.Url : null,
                        outcome.Succeeded ? null : outcome.Error,
                        outcome.CreatedAt);
                    changed.Add(index);
                }
                else if (item.State == "running" || item.StartedAt is not null)
                {
                    item.Requeue();
                    changed.Add(index);
                }
            }
        }

        return changed;
    }
}

/// <summary>
/// Resumes stored runs that were not finished when the API stopped (called once by the worker on start).
/// Items are reconciled with their generation rows, then the run is queued again; a run with nothing left to do is
/// completed.
/// </summary>
public sealed class JobResumeRunRecovery
{
    private readonly IJobResumeRunStore _store;
    private readonly JobResumeRunRegistry _runs;
    private readonly ILogger<JobResumeRunRecovery> _logger;

    public JobResumeRunRecovery(IJobResumeRunStore store, JobResumeRunRegistry runs, ILogger<JobResumeRunRecovery> logger)
    {
        _store = store;
        _runs = runs;
        _logger = logger;
    }

    /// <summary>Returns the runs queued again.</summary>
    public async Task<IReadOnlyList<JobResumeRun>> RecoverAsync(CancellationToken cancellationToken)
    {
        var resumed = new List<JobResumeRun>();
        foreach (var record in await _store.ListUnfinishedAsync(cancellationToken))
        {
            if (_runs.Get(record.RunId) is not null)
            {
                continue;
            }

            var run = JobResumeRun.FromRecord(record);
            var outcomes = await _store.ListGenerationOutcomesAsync(run.RunId, cancellationToken);
            var changed = JobResumeRunStates.Reconcile(run, outcomes);
            bool hasWork;
            lock (run.Sync)
            {
                hasWork = run.Items.Any(item => item.State == "queued");
            }

            if (!hasWork)
            {
                JobResumeRunStates.Finish(run, cancelled: false);
                await _store.UpdateAsync(run.ToRecord(), null, cancellationToken);
                _logger.LogInformation("Resume generation run completed on recovery run={RunId}", run.RunId);
                continue;
            }

            if (changed.Count > 0)
            {
                await _store.UpdateAsync(run.ToRecord(), changed, cancellationToken);
            }

            try
            {
                _runs.Register(run);
            }
            catch (ConflictException)
            {
                _logger.LogWarning("Resume generation run not resumed: its profile already has an active run run={RunId}", run.RunId);
                continue;
            }

            _runs.Enqueue(run.RunId);
            resumed.Add(run);
            int remaining;
            lock (run.Sync)
            {
                remaining = run.Items.Count(item => item.State == "queued");
            }

            _logger.LogInformation(
                "Resume generation resumed run={RunId} user={UserId} profile={ProfileId} remaining={Remaining} items={Count}",
                run.RunId,
                run.UserId,
                run.ProfileId,
                remaining,
                run.Items.Count);
        }

        return resumed;
    }
}
