using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Domain.Automation;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.Automation;

/// <summary>
/// Pipeline automation: Update (copy new source rows onto the profile main tab) and then queue resume
/// generation for rows without a resume, either on demand ("Update + generate") or every N hours.
/// </summary>
public sealed class PipelineAutomationService
{
    private readonly IPipelineAutomationRepository _automations;
    private readonly IJobPipelineRepository _entries;
    private readonly IJobCatalogRepository _catalog;
    private readonly JobPipelineService _pipeline;
    private readonly JobResumeGenerationService _resumes;
    private readonly AutomationRunRegistry _runs;
    private readonly JobApplicationActivity _activity;
    private readonly ILogger<PipelineAutomationService> _logger;

    public PipelineAutomationService(
        IPipelineAutomationRepository automations,
        IJobPipelineRepository entries,
        IJobCatalogRepository catalog,
        JobPipelineService pipeline,
        JobResumeGenerationService resumes,
        AutomationRunRegistry runs,
        JobApplicationActivity activity,
        ILogger<PipelineAutomationService> logger)
    {
        _automations = automations;
        _entries = entries;
        _catalog = catalog;
        _pipeline = pipeline;
        _resumes = resumes;
        _runs = runs;
        _activity = activity;
        _logger = logger;
    }

    public async Task<AutomationPipelinesDto> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var entries = await _entries.ListAsync(userId, cancellationToken);
        var automations = (await _automations.ListAsync(userId, cancellationToken))
            .ToDictionary(item => item.PipelineEntryId);
        var titles = await TitlesAsync(userId, cancellationToken);
        var blocked = new Dictionary<Guid, string?>();
        foreach (var profileId in entries.Select(entry => entry.ProfileId).Distinct())
        {
            blocked[profileId] = await _resumes.ReadinessAsync(userId, profileId, cancellationToken);
        }

        var pipelines = entries
            .Select(entry =>
            {
                automations.TryGetValue(entry.Id, out var automation);
                return new PipelineAutomationDto(
                    entry.Id,
                    entry.ProfileId,
                    titles.GetValueOrDefault(entry.ProfileId, "Unknown profile"),
                    titles.GetValueOrDefault(entry.SourceId, "Unknown source"),
                    entry.LocationName,
                    automation?.Enabled ?? false,
                    automation?.IntervalHours ?? PipelineAutomation.DefaultIntervalHours,
                    automation?.GenerateResumes ?? true,
                    automation?.NextRunAt,
                    automation?.LastRunAt,
                    automation?.LastStatus ?? string.Empty,
                    automation?.LastMessage ?? string.Empty,
                    blocked.GetValueOrDefault(entry.ProfileId));
            })
            .OrderBy(item => item.ProfileTitle, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.SourceTitle, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.LocationName, StringComparer.OrdinalIgnoreCase)
            .ToArray();
        return new AutomationPipelinesDto(
            pipelines,
            PipelineAutomation.AllowedIntervalHours,
            PipelineAutomation.DefaultIntervalHours,
            JobResumeGenerationService.MaxItemsPerRun,
            _runs.Active(userId)?.ToDto(),
            _runs.Last(userId)?.ToDto());
    }

    public async Task<AutomationPipelinesDto> SaveAsync(
        Guid userId,
        Guid pipelineId,
        PipelineAutomationWriteRequest request,
        CancellationToken cancellationToken)
    {
        var entry = await _entries.GetByIdAsync(userId, pipelineId, cancellationToken)
            ?? throw new NotFoundException("Pipeline row was not found.");
        if (!PipelineAutomation.IsAllowedInterval(request.IntervalHours))
        {
            throw new ValidationFailedException("Choose how often to run from the list.");
        }

        // Automatic resume generation needs the profile's prompt and API key; otherwise every run would just fail.
        if (request.Enabled && request.GenerateResumes
            && await _resumes.ReadinessAsync(userId, entry.ProfileId, cancellationToken) is { } reason)
        {
            throw new ValidationFailedException(
                $"Automatic resume generation can't be turned on yet. {reason} Or choose \"Update only\".");
        }

        var automation = (await _automations.ListAsync(userId, cancellationToken))
            .FirstOrDefault(item => item.PipelineEntryId == pipelineId);
        if (automation is null)
        {
            automation = PipelineAutomation.Create(userId, pipelineId);
            await _automations.AddAsync(automation, cancellationToken);
        }

        automation.Configure(request.Enabled, request.IntervalHours, request.GenerateResumes, DateTimeOffset.UtcNow);
        await _automations.SaveChangesAsync(cancellationToken);
        return await GetAsync(userId, cancellationToken);
    }

    public async Task<AutomationPipelinesDto> RequestRunAsync(
        Guid userId,
        AutomationRunRequest request,
        CancellationToken cancellationToken)
    {
        var entries = await _entries.ListAsync(userId, cancellationToken);
        var wanted = request.PipelineIds is { Count: > 0 } ids ? ids.ToHashSet() : null;
        var selected = entries.Where(entry => wanted is null || wanted.Contains(entry.Id)).ToArray();
        if (selected.Length == 0)
        {
            throw new ValidationFailedException("There is no pipeline row to run.");
        }

        var titles = await TitlesAsync(userId, cancellationToken);
        var items = selected
            .Select(entry => new AutomationRunItem(
                entry.Id,
                entry.ProfileId,
                Label(entry, titles),
                request.GenerateResumes))
            .ToArray();
        if (_runs.TryQueue(userId, "manual", items) is null)
        {
            throw new ConflictException("An automation run is already in progress. Wait for it to finish.");
        }

        return await GetAsync(userId, cancellationToken);
    }

    /// <summary>Stops the user's queued or running run. Pipelines already updated stay updated.</summary>
    public async Task<AutomationPipelinesDto> CancelRunAsync(Guid userId, CancellationToken cancellationToken)
    {
        _runs.Cancel(userId);
        return await GetAsync(userId, cancellationToken);
    }

    /// <summary>Called by the worker every minute: queues one run per user with every pipeline that is due.</summary>
    public async Task<int> QueueDueAsync(CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var due = await _automations.ListDueAsync(now, cancellationToken);
        var queued = 0;
        foreach (var group in due.GroupBy(item => item.UserId))
        {
            if (_runs.Active(group.Key) is not null)
            {
                continue;
            }

            var entries = (await _entries.ListAsync(group.Key, cancellationToken)).ToDictionary(entry => entry.Id);
            var titles = await TitlesAsync(group.Key, cancellationToken);
            var items = group
                .Where(automation => entries.ContainsKey(automation.PipelineEntryId))
                .Select(automation =>
                {
                    var entry = entries[automation.PipelineEntryId];
                    return new AutomationRunItem(entry.Id, entry.ProfileId, Label(entry, titles), automation.GenerateResumes);
                })
                .ToArray();
            if (items.Length > 0 && _runs.TryQueue(group.Key, "schedule", items) is not null)
            {
                queued++;
            }
        }

        return queued;
    }

    public async Task ExecuteAsync(Guid userId, CancellationToken stoppingToken)
    {
        var run = _runs.Active(userId);
        if (run is null)
        {
            return;
        }

        run.StartedAt = DateTimeOffset.UtcNow;
        // Stops on server shutdown or when the user presses Stop.
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, run.Cancellation.Token);
        var cancellationToken = linked.Token;

        // 1. Update every pipeline row (copy new source rows onto the profile main tab).
        foreach (var item in run.Items)
        {
            if (run.StopRequested)
            {
                break;
            }

            run.Message = $"Updating {item.Label}";
            item.State = "updating";
            try
            {
                var result = await _pipeline.ApplyAsync(userId, item.PipelineId, cancellationToken);
                item.Added = result.Added;
                item.State = "done";
                item.Message = result.Added == 0
                    ? "No new rows."
                    : $"Added {result.Added} new row(s).";
                if (result.Banned > 0)
                {
                    item.Message += $" Blocked {result.Banned} banned company match(es).";
                }
            }
            catch (Exception exception) when (IsExpected(exception))
            {
                item.State = "failed";
                item.Message = $"Update failed: {exception.Message}";
            }
            catch (OperationCanceledException) when (run.StopRequested && !stoppingToken.IsCancellationRequested)
            {
                item.State = "cancelled";
                item.Message = "Stopped by you while updating.";
            }
        }

        // 2. Queue resumes once per profile (several pipeline rows can feed the same profile).
        foreach (var profile in run.Items
                     .Where(item => item.GenerateResumes && item.State == "done")
                     .GroupBy(item => item.ProfileId))
        {
            if (run.StopRequested)
            {
                AppendAll(profile, "Resumes not queued: stopped by you.");
                continue;
            }

            var first = profile.First();
            run.Message = $"Checking resumes for {first.Label}";
            try
            {
                var listings = await _resumes.GetListingsAsync(userId, profile.Key, cancellationToken);
                if (!listings.Ready)
                {
                    MarkWarning(profile, $"Resumes not generated: {listings.NotReadyReason}");
                    continue;
                }

                var waiting = listings.Listings
                    .Where(listing => listing.Status == "none" && !listing.Locked)
                    .ToArray();
                if (waiting.Length == 0)
                {
                    AppendAll(profile, "No rows waiting for a resume.");
                    continue;
                }

                var batch = waiting.Take(JobResumeGenerationService.MaxItemsPerRun).ToArray();
                await _resumes.StartAsync(
                    userId,
                    profile.Key,
                    new JobResumeGenerateRequest(batch
                        .Select(listing => new JobResumeGenerateItem(listing.RowNumber, listing.ListingKey))
                        .ToArray()),
                    cancellationToken);
                first.ResumesQueued = batch.Length;
                var note = $"Queued {batch.Length} resume(s) for {listings.ProfileTitle}.";
                if (waiting.Length > batch.Length)
                {
                    note += $" {waiting.Length - batch.Length} more wait for the next run (max {JobResumeGenerationService.MaxItemsPerRun} per run).";
                }

                AppendAll(profile, note);
            }
            catch (Exception exception) when (IsExpected(exception))
            {
                MarkWarning(profile, $"Resumes not generated: {exception.Message}");
            }
            catch (OperationCanceledException) when (run.StopRequested && !stoppingToken.IsCancellationRequested)
            {
                AppendAll(profile, "Resumes not queued: stopped by you.");
            }
        }

        if (run.StopRequested)
        {
            foreach (var item in run.Items.Where(item => item.State == "pending"))
            {
                item.State = "cancelled";
                item.Message = "Not run: stopped by you.";
            }
        }

        // 3. Record the outcome on each pipeline's schedule, and in the activity log.
        var failed = run.Items.Count(item => item.State == "failed");
        var warnings = run.Items.Count(item => item.State == "warning");
        run.Outcome = run.StopRequested ? "cancelled" : failed == run.Items.Count ? "failed" : failed + warnings > 0 ? "warning" : "ok";
        var added = run.Items.Sum(item => item.Added);
        var queued = run.Items.Sum(item => item.ResumesQueued);
        run.Message = $"{(run.Trigger == "schedule" ? "Scheduled run" : "Run")} {(run.StopRequested ? "stopped by you" : "finished")}: added {added} row(s) on {run.Items.Count} pipeline(s)"
            + (run.Items.Any(item => item.GenerateResumes) ? $", queued {queued} resume(s)." : ".")
            + (failed > 0 ? $" {failed} pipeline(s) failed." : string.Empty)
            + (warnings > 0 ? $" {warnings} need attention." : string.Empty);

        var automations = (await _automations.ListAsync(userId, CancellationToken.None))
            .ToDictionary(item => item.PipelineEntryId);
        var finishedAt = DateTimeOffset.UtcNow;
        foreach (var item in run.Items)
        {
            if (automations.TryGetValue(item.PipelineId, out var automation)
                && (run.Trigger == "schedule" || automation.Enabled))
            {
                automation.RecordRun(
                    finishedAt,
                    item.State switch { "failed" => "failed", "warning" => "warning", "cancelled" => "cancelled", _ => "ok" },
                    item.Message);
            }
        }

        await _automations.SaveChangesAsync(CancellationToken.None);
        await _activity.WriteAsync(
            userId,
            "automation",
            run.Trigger == "schedule" ? "pipeline-schedule" : "pipeline-run",
            run.Trigger == "schedule"
                ? $"Automation: added {added} row(s), queued {queued} resume(s)"
                : $"Update + generate: added {added} row(s), queued {queued} resume(s)",
            string.Join(" ", run.Items.Select(item => $"{item.Label}: {item.Message}")),
            CancellationToken.None);
        run.FinishedAt = finishedAt;
        _logger.LogInformation(
            "Automation run finished user={UserId} trigger={Trigger} pipelines={Count} added={Added} queued={Queued}",
            userId,
            run.Trigger,
            run.Items.Count,
            added,
            queued);
    }

    private static void AppendAll(IEnumerable<AutomationRunItem> items, string note)
    {
        foreach (var item in items)
        {
            item.Message = $"{item.Message} {note}".Trim();
        }
    }

    private static void MarkWarning(IEnumerable<AutomationRunItem> items, string note)
    {
        foreach (var item in items)
        {
            item.State = "warning";
            item.Message = $"{item.Message} {note}".Trim();
        }
    }

    private static bool IsExpected(Exception exception)
    {
        return exception is ValidationFailedException
            or NotFoundException
            or ConflictException
            or GoogleOAuthException;
    }

    private async Task<Dictionary<Guid, string>> TitlesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var profiles = await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        var sources = await _catalog.ListAsync(userId, JobCatalogKind.Source, cancellationToken);
        return profiles.Concat(sources).ToDictionary(item => item.Id, item => item.Title);
    }

    private static string Label(JobPipelineEntry entry, IReadOnlyDictionary<Guid, string> titles)
    {
        return $"{titles.GetValueOrDefault(entry.ProfileId, "Profile")} ← {titles.GetValueOrDefault(entry.SourceId, "Source")} · {entry.LocationName}";
    }
}
