using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Flexis.Tests;

/// <summary>State machine and restart recovery of stored resume generation runs, with a fake generator.</summary>
public sealed class JobResumeRunPersistenceTests
{
    private static readonly Guid Group = Guid.NewGuid();

    [Fact]
    public async Task New_run_is_stored_with_queued_items()
    {
        var store = new FakeRunStore();
        var run = NewRun(3);

        await Tracker(store).CreateAsync(run, CancellationToken.None);

        var stored = store.Runs[run.RunId];
        Assert.Equal("running", stored.State);
        Assert.Equal(3, stored.Items.Count);
        Assert.All(stored.Items, item => Assert.Equal("queued", item.State));
        Assert.Equal([0, 1, 2], stored.Items.Select(item => item.Ordinal));
    }

    [Fact]
    public async Task Progress_is_written_per_item()
    {
        var store = new FakeRunStore();
        var tracker = Tracker(store);
        var run = NewRun(2);
        await tracker.CreateAsync(run, CancellationToken.None);

        run.Items[0].State = "running";
        await tracker.ItemChangedAsync(run, run.Items[0]);
        Assert.Equal("running", store.Runs[run.RunId].Items[0].State);
        Assert.Equal([0], store.LastOrdinals!);

        run.Items[0].State = "succeeded";
        run.Items[0].Url = "https://example.test/a";
        await tracker.ItemChangedAsync(run, run.Items[0]);
        Assert.Equal("succeeded", store.Runs[run.RunId].Items[0].State);
        Assert.Equal("queued", store.Runs[run.RunId].Items[1].State);
    }

    [Fact]
    public async Task A_failed_progress_write_does_not_stop_the_run()
    {
        var store = new FakeRunStore();
        var tracker = Tracker(store);
        var run = NewRun(1);
        await tracker.CreateAsync(run, CancellationToken.None);
        store.FailUpdates = true;

        run.Items[0].State = "running";
        await tracker.ItemChangedAsync(run, run.Items[0]);

        Assert.Equal("queued", store.Runs[run.RunId].Items[0].State);
    }

    [Fact]
    public void Finish_skips_what_is_left()
    {
        var run = NewRun(3);
        run.Items[0].State = "succeeded";
        run.Items[1].State = "running";

        JobResumeRunStates.Finish(run, cancelled: true);

        Assert.Equal("cancelled", run.State);
        Assert.NotNull(run.FinishedAt);
        Assert.Equal(["succeeded", "skipped", "skipped"], run.Items.Select(item => item.State));
        Assert.Equal(JobResumeRunStates.CancelledError, run.Items[2].Error);

        var completed = NewRun(1);
        JobResumeRunStates.Finish(completed, cancelled: false);
        Assert.Equal("completed", completed.State);
    }

    [Fact]
    public async Task Shutdown_keeps_the_run_running_and_requeues_the_item_in_flight()
    {
        var store = new FakeRunStore();
        var tracker = Tracker(store);
        var run = NewRun(3);
        await tracker.CreateAsync(run, CancellationToken.None);
        run.Items[0].State = "succeeded";
        run.Items[1].Begin([("ai", "AI")]);
        run.Items[1].State = "running";

        await tracker.InterruptedAsync(run);

        var stored = store.Runs[run.RunId];
        Assert.Equal("running", stored.State);
        Assert.Null(stored.FinishedAt);
        Assert.Equal(["succeeded", "queued", "queued"], stored.Items.Select(item => item.State));
        Assert.Null(stored.Items[1].StartedAt);
    }

    [Fact]
    public void Reconcile_follows_the_generation_rows_of_the_run()
    {
        var run = NewRun(5);
        run.Items[0].State = "succeeded";
        run.Items[1].Begin([("ai", "AI")]);
        run.Items[1].State = "running"; // crashed after its resume was saved
        run.Items[2].Begin([("ai", "AI")]);
        run.Items[2].State = "running"; // crashed mid-generation
        run.Items[3].State = "queued"; // its failure row was written, the progress write was lost
        run.Items[4].State = "queued";
        var at = DateTimeOffset.UtcNow;
        var outcomes = new[]
        {
            new JobResumeRunGenerationOutcome(run.Items[1].ListingKey, true, "https://example.test/1", string.Empty, at),
            new JobResumeRunGenerationOutcome(run.Items[3].ListingKey, false, string.Empty, "No JD.", at)
        };

        var changed = JobResumeRunStates.Reconcile(run, outcomes);

        Assert.Equal([1, 2, 3], changed);
        Assert.Equal(["succeeded", "succeeded", "queued", "failed", "queued"], run.Items.Select(item => item.State));
        Assert.Equal("https://example.test/1", run.Items[1].Url);
        Assert.Equal("No JD.", run.Items[3].Error);
        Assert.Null(run.Items[2].StartedAt);
    }

    [Fact]
    public void Reconcile_uses_the_latest_attempt_of_a_listing()
    {
        var run = NewRun(1);
        run.Items[0].State = "running";
        var at = DateTimeOffset.UtcNow;

        JobResumeRunStates.Reconcile(run, [
            new(run.Items[0].ListingKey, false, string.Empty, "old", at.AddMinutes(-1)),
            new(run.Items[0].ListingKey, true, "https://example.test/new", string.Empty, at)
        ]);

        Assert.Equal("succeeded", run.Items[0].State);
    }

    [Fact]
    public async Task Recovery_queues_unfinished_runs_again()
    {
        var store = new FakeRunStore();
        var run = NewRun(3);
        await Tracker(store).CreateAsync(run, CancellationToken.None);
        run.Items[0].State = "succeeded";
        run.Items[1].State = "running";
        await Tracker(store).RunChangedAsync(run);

        var registry = new JobResumeRunRegistry();
        var resumed = await Recovery(store, registry).RecoverAsync(CancellationToken.None);

        var restored = Assert.Single(resumed);
        Assert.Equal(run.RunId, restored.RunId);
        Assert.Same(restored, registry.Get(run.RunId));
        Assert.True(registry.Queue.TryRead(out var queued));
        Assert.Equal(run.RunId, queued);
        Assert.Equal(["succeeded", "queued", "queued"], restored.Items.Select(item => item.State));
        Assert.Equal("queued", store.Runs[run.RunId].Items[1].State);
        Assert.Equal(run.StartedAt, restored.StartedAt);
    }

    [Fact]
    public async Task Recovery_completes_a_run_with_nothing_left()
    {
        var store = new FakeRunStore();
        var run = NewRun(2);
        await Tracker(store).CreateAsync(run, CancellationToken.None);
        run.Items[0].State = "failed";
        run.Items[1].State = "running";
        await Tracker(store).RunChangedAsync(run);
        store.Outcomes.Add((run.RunId, new(run.Items[1].ListingKey, true, "https://example.test/x", string.Empty, DateTimeOffset.UtcNow)));

        var registry = new JobResumeRunRegistry();
        var resumed = await Recovery(store, registry).RecoverAsync(CancellationToken.None);

        Assert.Empty(resumed);
        Assert.Null(registry.Get(run.RunId));
        Assert.False(registry.Queue.TryRead(out _));
        var stored = store.Runs[run.RunId];
        Assert.Equal("completed", stored.State);
        Assert.NotNull(stored.FinishedAt);
        Assert.Equal(["failed", "succeeded"], stored.Items.Select(item => item.State));
    }

    [Fact]
    public async Task Recovery_ignores_finished_runs()
    {
        var store = new FakeRunStore();
        var run = NewRun(1);
        await Tracker(store).CreateAsync(run, CancellationToken.None);
        JobResumeRunStates.Finish(run, cancelled: true);
        await Tracker(store).RunChangedAsync(run);

        var resumed = await Recovery(store, new JobResumeRunRegistry()).RecoverAsync(CancellationToken.None);

        Assert.Empty(resumed);
        Assert.Equal("cancelled", store.Runs[run.RunId].State);
    }

    [Fact]
    public void One_active_run_per_profile()
    {
        var registry = new JobResumeRunRegistry();
        var first = NewRun(1);
        registry.Start(first);
        var second = new JobResumeRun(Group, first.ProfileId, "P", "anthropic", "m", [Item(9)]);

        Assert.Throws<ConflictException>(() => registry.Register(second));

        registry.Remove(first.RunId);
        registry.Register(second);
        Assert.Same(second, registry.ActiveForProfile(Group, first.ProfileId));
    }

    [Fact]
    public async Task Restart_mid_run_resumes_and_generates_each_listing_once()
    {
        var store = new FakeRunStore();
        var generator = new FakeGenerator(store);

        // Process 1: starts a 5-item run; it crashes while the third item is generating (after its resume was saved,
        // before the item's progress write).
        var registry1 = new JobResumeRunRegistry();
        var run = NewRun(5);
        registry1.Register(run);
        await Tracker(store).CreateAsync(run, CancellationToken.None);
        registry1.Enqueue(run.RunId);
        generator.CrashAfterSaveOnCall = 3;
        await Assert.ThrowsAsync<SimulatedCrash>(() => FakeExecuteAsync(run, Tracker(store), generator, CancellationToken.None));

        var afterCrash = store.Runs[run.RunId];
        Assert.Equal("running", afterCrash.State);
        Assert.Equal(["succeeded", "succeeded", "running", "queued", "queued"], afterCrash.Items.Select(item => item.State));

        // Process 2: recovery reconciles the third item with its saved resume and queues the rest.
        var registry2 = new JobResumeRunRegistry();
        generator.CrashAfterSaveOnCall = null;
        generator.Crashed = false;
        var resumed = Assert.Single(await Recovery(store, registry2).RecoverAsync(CancellationToken.None));
        Assert.Equal(["succeeded", "succeeded", "succeeded", "queued", "queued"], resumed.Items.Select(item => item.State));
        Assert.True(registry2.Queue.TryRead(out var queued) && queued == run.RunId);

        await FakeExecuteAsync(resumed, Tracker(store), generator, CancellationToken.None);

        var final = store.Runs[run.RunId];
        Assert.Equal("completed", final.State);
        Assert.All(final.Items, item => Assert.Equal("succeeded", item.State));
        Assert.Equal(run.Items.Select(item => item.ListingKey), generator.Generated);
        Assert.Equal(5, resumed.ToDto().Succeeded);
    }

    [Fact]
    public async Task Graceful_shutdown_mid_item_reruns_that_item_after_restart()
    {
        var store = new FakeRunStore();
        var generator = new FakeGenerator(store);
        var run = NewRun(3);
        new JobResumeRunRegistry().Register(run);
        await Tracker(store).CreateAsync(run, CancellationToken.None);
        using var stopping = new CancellationTokenSource();
        generator.StopHostOnCall = (2, stopping);

        await FakeExecuteAsync(run, Tracker(store), generator, stopping.Token);

        Assert.Equal(["succeeded", "queued", "queued"], store.Runs[run.RunId].Items.Select(item => item.State));
        Assert.Equal("running", store.Runs[run.RunId].State);

        generator.StopHostOnCall = null;
        var resumed = Assert.Single(await Recovery(store, new JobResumeRunRegistry()).RecoverAsync(CancellationToken.None));
        await FakeExecuteAsync(resumed, Tracker(store), generator, CancellationToken.None);

        Assert.Equal("completed", store.Runs[run.RunId].State);
        // The interrupted listing ran twice (no resume was saved the first time); the others once.
        Assert.Equal(
            [run.Items[0].ListingKey, run.Items[1].ListingKey, run.Items[1].ListingKey, run.Items[2].ListingKey],
            generator.Generated);
    }

    [Fact]
    public async Task Generation_failures_are_stored_as_failed_items()
    {
        var store = new FakeRunStore();
        var generator = new FakeGenerator(store) { FailListing = "key-1" };
        var run = NewRun(3);
        await Tracker(store).CreateAsync(run, CancellationToken.None);

        await FakeExecuteAsync(run, Tracker(store), generator, CancellationToken.None);

        var stored = store.Runs[run.RunId];
        Assert.Equal("completed", stored.State);
        Assert.Equal(["succeeded", "failed", "succeeded"], stored.Items.Select(item => item.State));
        Assert.Equal("AI unreachable", stored.LastError);
    }

    /// <summary>
    /// The item loop of JobResumeGenerationService.ExecuteAsync, reduced to its state transitions and tracker calls,
    /// around a fake generator.
    /// </summary>
    private static async Task FakeExecuteAsync(
        JobResumeRun run,
        JobResumeRunTracker tracker,
        FakeGenerator generator,
        CancellationToken stoppingToken)
    {
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, run.Cancellation.Token);
        try
        {
            foreach (var item in run.Items)
            {
                if (linked.Token.IsCancellationRequested)
                {
                    break;
                }

                if (item.State != "queued")
                {
                    continue;
                }

                lock (run.Sync)
                {
                    item.State = "running";
                }

                item.Begin([("ai", "AI")]);
                await tracker.ItemChangedAsync(run, item);
                try
                {
                    var url = await generator.GenerateAsync(run, item, linked.Token);
                    item.Finish(succeeded: true);
                    lock (run.Sync)
                    {
                        item.State = "succeeded";
                        item.Url = url;
                    }
                }
                catch (OperationCanceledException) when (linked.Token.IsCancellationRequested)
                {
                    if (run.Cancellation.IsCancellationRequested)
                    {
                        lock (run.Sync)
                        {
                            item.State = "skipped";
                            item.Error = JobResumeRunStates.CancelledError;
                        }
                    }
                    else
                    {
                        lock (run.Sync)
                        {
                            item.Requeue();
                        }
                    }

                    break;
                }
                catch (InvalidOperationException exception)
                {
                    lock (run.Sync)
                    {
                        item.State = "failed";
                        item.Error = exception.Message;
                        run.LastError = exception.Message;
                    }
                }

                await tracker.ItemChangedAsync(run, item);
            }
        }
        finally
        {
            if (stoppingToken.IsCancellationRequested && !run.Cancellation.IsCancellationRequested)
            {
                await tracker.InterruptedAsync(run);
            }
            else if (!generator.Crashed)
            {
                JobResumeRunStates.Finish(run, run.Cancellation.IsCancellationRequested);
                await tracker.RunChangedAsync(run);
            }
        }
    }

    private sealed class SimulatedCrash : Exception;

    private sealed class FakeGenerator(FakeRunStore store)
    {
        private int _calls;

        public List<string> Generated { get; } = [];

        public int? CrashAfterSaveOnCall { get; set; }

        public (int Call, CancellationTokenSource Host)? StopHostOnCall { get; set; }

        public string? FailListing { get; init; }

        public bool Crashed { get; set; }

        public Task<string> GenerateAsync(JobResumeRun run, JobResumeRunItem item, CancellationToken cancellationToken)
        {
            _calls++;
            Generated.Add(item.ListingKey);
            if (StopHostOnCall is { } stop && stop.Call == _calls)
            {
                stop.Host.Cancel();
                cancellationToken.ThrowIfCancellationRequested();
            }

            if (item.ListingKey == FailListing)
            {
                store.Outcomes.Add((run.RunId, new(item.ListingKey, false, string.Empty, "AI unreachable", DateTimeOffset.UtcNow)));
                throw new InvalidOperationException("AI unreachable");
            }

            var url = $"https://example.test/{item.ListingKey}";
            store.Outcomes.Add((run.RunId, new(item.ListingKey, true, url, string.Empty, DateTimeOffset.UtcNow)));
            if (CrashAfterSaveOnCall == _calls)
            {
                Crashed = true;
                throw new SimulatedCrash();
            }

            return Task.FromResult(url);
        }
    }

    private sealed class FakeRunStore : IJobResumeRunStore
    {
        public Dictionary<Guid, JobResumeRunRecord> Runs { get; } = [];

        public List<(Guid RunId, JobResumeRunGenerationOutcome Outcome)> Outcomes { get; } = [];

        public IReadOnlyCollection<int>? LastOrdinals { get; private set; }

        public bool FailUpdates { get; set; }

        public Task InsertAsync(JobResumeRunRecord run, CancellationToken cancellationToken)
        {
            Runs.Add(run.RunId, run);
            return Task.CompletedTask;
        }

        public Task UpdateAsync(JobResumeRunRecord run, IReadOnlyCollection<int>? ordinals, CancellationToken cancellationToken)
        {
            if (FailUpdates)
            {
                throw new InvalidOperationException("database down");
            }

            LastOrdinals = ordinals;
            var current = Runs[run.RunId];
            var items = current.Items
                .Select(item => ordinals is null || ordinals.Contains(item.Ordinal) ? run.Items[item.Ordinal] : item)
                .ToArray();
            Runs[run.RunId] = run with { Items = items };
            return Task.CompletedTask;
        }

        public Task<JobResumeRunRecord?> GetAsync(Guid runId, CancellationToken cancellationToken) =>
            Task.FromResult(Runs.GetValueOrDefault(runId));

        public Task<IReadOnlyList<JobResumeRunRecord>> ListUnfinishedAsync(CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<JobResumeRunRecord>>(Runs.Values.Where(run => run.State == "running").ToArray());

        public Task<IReadOnlyList<JobResumeRunRecord>> ListForUserAsync(Guid userId, DateTimeOffset finishedSince, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<JobResumeRunRecord>>(Runs.Values
                .Where(run => run.UserId == userId && (run.State == "running" || run.FinishedAt >= finishedSince))
                .ToArray());

        public Task<JobResumeRunRecord?> GetUnfinishedForProfileAsync(Guid userId, Guid profileId, CancellationToken cancellationToken) =>
            Task.FromResult(Runs.Values.FirstOrDefault(run => run.UserId == userId && run.ProfileId == profileId && run.State == "running"));

        public Task<IReadOnlyList<JobResumeRunGenerationOutcome>> ListGenerationOutcomesAsync(Guid runId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<JobResumeRunGenerationOutcome>>(Outcomes.Where(item => item.RunId == runId).Select(item => item.Outcome).ToArray());

        public Task<int> PruneAsync(DateTimeOffset finishedBefore, CancellationToken cancellationToken)
        {
            var old = Runs.Values.Where(run => run.State != "running" && run.FinishedAt < finishedBefore).Select(run => run.RunId).ToArray();
            foreach (var id in old)
            {
                Runs.Remove(id);
            }

            return Task.FromResult(old.Length);
        }
    }

    private static JobResumeRunTracker Tracker(FakeRunStore store) => new(store, NullLogger<JobResumeRunTracker>.Instance);

    private static JobResumeRunRecovery Recovery(FakeRunStore store, JobResumeRunRegistry registry) =>
        new(store, registry, NullLogger<JobResumeRunRecovery>.Instance);

    private static JobResumeRun NewRun(int items) =>
        new(Group, Guid.NewGuid(), "Profile", "anthropic", "model", Enumerable.Range(0, items).Select(Item).ToArray());

    private static JobResumeRunItem Item(int index) =>
        new(index + 2, $"key-{index}", $"Company {index}", "Engineer", $"https://jobs.test/{index}", "JD text");
}
