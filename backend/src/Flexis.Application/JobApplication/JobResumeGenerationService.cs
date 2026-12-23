using System.Text;
using System.Text.RegularExpressions;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.MailCheck;
using Flexis.Application.Resume;
using Flexis.Domain.Ai;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Generates resumes for listings on a profile main tab. Generic: one request writes resume JSON from the profile
/// prompt and the job description. Two step: a career request, then a resume request that gets the career. Then Flexis renders it to PDF, uploads it to Drive (Flexis/Resumes/&lt;profile&gt;) shared
/// as anyone with the link, and writes the link into the listing's Download cell.
/// </summary>
public sealed partial class JobResumeGenerationService
{
    public const int MaxItemsPerRun = 200;
    private const int JdPreviewLength = 1500;
    private const int MaxJdLength = 30000;
    // Thinking models (e.g. Claude Haiku 5.5) spend output tokens on thinking before writing the JSON; a long
    // rule-heavy prompt used ~12k thinking tokens for a ~3k-token resume, so 16k was too tight.
    private const int MaxOutputTokens = 32000;

    private readonly IJobResumeRepository _resume;
    private readonly IJobCatalogRepository _catalog;
    private readonly GoogleAccessTokenService _tokens;
    private readonly GoogleDriveLayoutService _driveLayout;
    private readonly IGoogleDriveGateway _drive;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly AiKeyStore _aiKeys;
    private readonly IEnumerable<IAiJsonGateway> _ai;
    private readonly IResumePdfRenderer _renderer;
    private readonly JobResumeRunRegistry _runs;
    private readonly IJobResumeRunStore _runStore;
    private readonly JobResumeRunTracker _tracker;
    private readonly JobApplicationActivity _activity;
    private readonly AiUsageService _aiUsage;
    private readonly AiDailyLimitService _limits;
    private readonly ILogger<JobResumeGenerationService> _logger;

    public JobResumeGenerationService(
        IJobResumeRepository resume,
        IJobCatalogRepository catalog,
        GoogleAccessTokenService tokens,
        GoogleDriveLayoutService driveLayout,
        IGoogleDriveGateway drive,
        IGoogleSheetsWorkspace sheets,
        AiKeyStore aiKeys,
        IEnumerable<IAiJsonGateway> ai,
        IResumePdfRenderer renderer,
        JobResumeRunRegistry runs,
        IJobResumeRunStore runStore,
        JobResumeRunTracker tracker,
        JobApplicationActivity activity,
        AiUsageService aiUsage,
        AiDailyLimitService limits,
        ILogger<JobResumeGenerationService> logger)
    {
        _resume = resume;
        _catalog = catalog;
        _tokens = tokens;
        _driveLayout = driveLayout;
        _drive = drive;
        _sheets = sheets;
        _aiKeys = aiKeys;
        _ai = ai;
        _renderer = renderer;
        _runs = runs;
        _runStore = runStore;
        _tracker = tracker;
        _activity = activity;
        _aiUsage = aiUsage;
        _limits = limits;
        _logger = logger;
    }

    public async Task<JobResumeListingsDto> GetListingsAsync(
        Guid userId,
        Guid profileId,
        CancellationToken cancellationToken)
    {
        var profile = await RequireProfileAsync(userId, profileId, cancellationToken);
        var config = await ResolveConfigAsync(userId, profile, cancellationToken);
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var main = await RequireMainSheetAsync(access.AccessToken, profile, cancellationToken);
        var rows = await _sheets.ReadProfileListingRowsAsync(access.AccessToken, profile.SpreadsheetId, main.Name, cancellationToken);
        var locked = await ReadLockedRowsAsync(access.AccessToken, profile.SpreadsheetId, main.Name, rows, cancellationToken);
        var history = (await _resume.ListLatestGenerationsAsync(userId, profileId, cancellationToken))
            .ToDictionary(item => item.ListingKey, StringComparer.Ordinal);
        var active = await ActiveForProfileAsync(userId, profileId, cancellationToken);
        var activeItems = active?.ToDto().Items.ToDictionary(item => item.ListingKey, StringComparer.Ordinal)
            ?? new Dictionary<string, JobResumeRunItemDto>(StringComparer.Ordinal);

        var listings = rows
            .Select(row =>
            {
                var key = JobFinancialRules.ListingKey(row.Listing);
                history.TryGetValue(key, out var last);
                activeItems.TryGetValue(key, out var running);
                var download = IsUrl(row.Listing.Download) ? row.Listing.Download.Trim() : string.Empty;
                var status = running?.State switch
                {
                    "queued" => "queued",
                    "running" => "running",
                    _ => download.Length > 0
                        ? "generated"
                        : last is { Succeeded: false } ? "failed" : "none"
                };
                var error = status == "failed" ? last?.Error : null;
                var generatedAt = last is { Succeeded: true } ? last.CreatedAt : (DateTimeOffset?)null;
                return new JobResumeListingDto(
                    row.RowNumber,
                    key,
                    row.Listing.CompanyName,
                    row.Listing.Position,
                    row.Listing.Link,
                    Preview(row.Listing.Jd),
                    download,
                    status,
                    error,
                    generatedAt,
                    last?.HasPrompt == true,
                    locked.Contains(row.RowNumber));
            })
            .ToArray();

        return new JobResumeListingsDto(
            profile.Id,
            profile.Title,
            listings,
            listings.Count(item => item.Status == "generated"),
            config.NotReadyReason is null,
            config.NotReadyReason,
            AiModelDefaults.Slug(config.Choice.Provider),
            config.Choice.Model,
            config.StyleId,
            active?.ToDto());
    }

    /// <summary>Locked rows of a profile main tab; a lock that cannot be read never blocks the listing.</summary>
    private async Task<IReadOnlySet<int>> ReadLockedRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<JobListingSheetRow> rows,
        CancellationToken cancellationToken)
    {
        if (rows.Count == 0)
        {
            return new HashSet<int>();
        }

        try
        {
            return await _sheets.ReadLockedRowNumbersAsync(
                accessToken,
                spreadsheetId,
                sheetName,
                rows.Select(row => row.RowNumber).ToArray(),
                cancellationToken);
        }
        catch (GoogleOAuthException exception)
        {
            _logger.LogWarning(exception, "Could not read locked rows of {SheetName}", sheetName);
            return new HashSet<int>();
        }
    }

    /// <summary>
    /// Per-profile counts of listing rows, resumes generated (Download cell holds a URL), and rows still to generate.
    /// Profiles are read in parallel; a profile whose sheet cannot be read returns an error instead of failing the call.
    /// </summary>
    public async Task<IReadOnlyList<JobResumeProfileSummaryDto>> GetSummaryAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .Where(profile => !string.IsNullOrWhiteSpace(profile.SpreadsheetId))
            .ToArray();
        if (profiles.Length == 0)
        {
            return [];
        }

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        using var gate = new SemaphoreSlim(4);
        var tasks = profiles.Select(async profile =>
        {
            await gate.WaitAsync(cancellationToken);
            try
            {
                var rows = await _sheets.ReadProfileListingRowsAsync(
                    access.AccessToken,
                    profile.SpreadsheetId,
                    JobCatalogRules.SheetTabName(profile.Title),
                    cancellationToken);
                var tabName = JobCatalogRules.SheetTabName(profile.Title);
                var locked = await ReadLockedRowsAsync(access.AccessToken, profile.SpreadsheetId, tabName, rows, cancellationToken);
                var generated = rows.Count(row => IsUrl(row.Listing.Download));
                var lockedToGenerate = rows.Count(row => !IsUrl(row.Listing.Download) && locked.Contains(row.RowNumber));
                return new JobResumeProfileSummaryDto(
                    profile.Id,
                    profile.Title,
                    rows.Count,
                    generated,
                    rows.Count - generated - lockedToGenerate,
                    null,
                    lockedToGenerate);
            }
            catch (Exception exception) when (exception is ValidationFailedException or GoogleOAuthException or NotFoundException)
            {
                return new JobResumeProfileSummaryDto(profile.Id, profile.Title, 0, 0, 0, exception.Message);
            }
            finally
            {
                gate.Release();
            }
        });
        return await Task.WhenAll(tasks);
    }

    public async Task<JobResumeRunDto> StartAsync(
        Guid userId,
        Guid profileId,
        JobResumeGenerateRequest request,
        CancellationToken cancellationToken)
    {
        var profile = await RequireProfileAsync(userId, profileId, cancellationToken);
        var requested = (request.Items ?? [])
            .Where(item => !string.IsNullOrWhiteSpace(item.ListingKey))
            .DistinctBy(item => item.ListingKey, StringComparer.Ordinal)
            .ToList();
        if (requested.Count == 0)
        {
            throw new ValidationFailedException("Check at least one listing to generate.");
        }

        if (requested.Count > MaxItemsPerRun)
        {
            throw new ValidationFailedException($"Generate at most {MaxItemsPerRun} resumes per run.");
        }

        var config = await ResolveConfigAsync(userId, profile, cancellationToken);
        if (config.NotReadyReason is not null)
        {
            throw new ValidationFailedException(config.NotReadyReason);
        }

        // Fail fast on a deleted or mistyped key instead of failing every item of the run.
        await _aiKeys.ResolveAsync(userId, config.Choice.Key!.Id, cancellationToken);
        await _limits.EnsureAvailableAsync(userId, config.Choice.Key!.Id, cancellationToken);

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var main = await RequireMainSheetAsync(access.AccessToken, profile, cancellationToken);
        var rows = await _sheets.ReadProfileListingRowsAsync(access.AccessToken, profile.SpreadsheetId, main.Name, cancellationToken);
        var byKey = rows
            .GroupBy(row => JobFinancialRules.ListingKey(row.Listing), StringComparer.Ordinal)
            .ToDictionary(group => group.Key, group => group.First(), StringComparer.Ordinal);
        var items = new List<JobResumeRunItem>();
        foreach (var item in requested)
        {
            if (!byKey.TryGetValue(item.ListingKey, out var row))
            {
                throw new ValidationFailedException("A checked listing is no longer on the profile main tab. Reload the list and try again.");
            }

            items.Add(new JobResumeRunItem(
                row.RowNumber,
                item.ListingKey,
                row.Listing.CompanyName,
                row.Listing.Position,
                row.Listing.Link,
                row.Listing.Jd));
        }

        if (_runs.ActiveForProfile(userId, profile.Id) is null
            && await _runStore.GetUnfinishedForProfileAsync(userId, profile.Id, cancellationToken) is not null)
        {
            // Stored as running but not in this process: it resumes when the worker starts (or can be cancelled).
            throw new ConflictException("Resumes are already being generated for this profile. Wait for that run or cancel it.");
        }

        var run = new JobResumeRun(
            userId,
            profile.Id,
            profile.Title,
            AiModelDefaults.Slug(config.Choice.Provider),
            config.Choice.Model,
            items);
        _runs.Register(run);
        try
        {
            await _tracker.CreateAsync(run, CancellationToken.None);
        }
        catch
        {
            _runs.Remove(run.RunId);
            throw;
        }

        _runs.Enqueue(run.RunId);
        _logger.LogInformation(
            "Resume generation queued run={RunId} user={UserId} profile={ProfileId} items={Count} model={Model}",
            run.RunId,
            userId,
            profile.Id,
            items.Count,
            config.Choice.Model);
        return run.ToDto();
    }

    /// <summary>Page 1 of the built-in sample resume in a style, as PNG. Cached per style for the life of the process.</summary>
    public byte[] RenderStylePreview(int styleId)
    {
        if (!ResumeStyles.IsValid(styleId))
        {
            throw new NotFoundException("Resume style was not found.");
        }

        return PreviewCache.GetOrAdd(styleId, id => _renderer.RenderPreviewPng(ResumeSample.Sample, id));
    }

    private static readonly System.Collections.Concurrent.ConcurrentDictionary<int, byte[]> PreviewCache = new();

    /// <summary>
    /// The group's runs: active ones and those finished in the last 30 minutes. Runs this process holds come from
    /// memory (live progress); the others from job_resume_runs (e.g. after a restart, or on an instance without workers).
    /// </summary>
    public async Task<IReadOnlyList<JobResumeRunDto>> ListRunsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var live = _runs.ListForUser(userId);
        var liveIds = live.Select(run => run.RunId).ToHashSet();
        var stored = await _runStore.ListForUserAsync(
            userId,
            DateTimeOffset.UtcNow - JobResumeRunRegistry.FinishedRetention,
            cancellationToken);
        return live
            .Concat(stored.Where(record => !liveIds.Contains(record.RunId)).Select(JobResumeRun.FromRecord))
            .OrderByDescending(run => run.StartedAt)
            .Select(run => run.ToDto())
            .ToArray();
    }

    public async Task<JobResumeRunDto> CancelAsync(Guid userId, Guid runId, CancellationToken cancellationToken)
    {
        var run = _runs.Get(runId);
        if (run is not null)
        {
            if (run.UserId != userId)
            {
                throw new NotFoundException("Resume generation run was not found.");
            }

            if (run.IsActive)
            {
                run.Cancellation.Cancel();
            }

            return run.ToDto();
        }

        // Not in this process: cancel the stored run so no restart resumes it.
        var record = await _runStore.GetAsync(runId, cancellationToken);
        if (record is null || record.UserId != userId)
        {
            throw new NotFoundException("Resume generation run was not found.");
        }

        var stored = JobResumeRun.FromRecord(record);
        if (stored.IsActive)
        {
            JobResumeRunStates.Finish(stored, cancelled: true);
            await _runStore.UpdateAsync(stored.ToRecord(), null, cancellationToken);
            _logger.LogInformation("Resume generation stored run cancelled run={RunId}", runId);
        }

        return stored.ToDto();
    }

    private async Task<JobResumeRun?> ActiveForProfileAsync(Guid userId, Guid profileId, CancellationToken cancellationToken)
    {
        if (_runs.ActiveForProfile(userId, profileId) is { } live)
        {
            return live;
        }

        var stored = await _runStore.GetUnfinishedForProfileAsync(userId, profileId, cancellationToken);
        return stored is null ? null : JobResumeRun.FromRecord(stored);
    }

    /// <summary>Runs every item of a queued run. Called by the background worker in its own scope.</summary>
    public async Task ExecuteAsync(Guid runId, CancellationToken stoppingToken)
    {
        var run = _runs.Get(runId);
        if (run is null || !run.IsActive)
        {
            return;
        }

        using var linked = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, run.Cancellation.Token);
        var cancellationToken = linked.Token;
        try
        {
            var profile = await RequireProfileAsync(run.UserId, run.ProfileId, cancellationToken);
            var config = await ResolveConfigAsync(run.UserId, profile, cancellationToken);
            if (config.NotReadyReason is not null)
            {
                FailRemaining(run, config.NotReadyReason);
                return;
            }

            var gateway = _ai.FirstOrDefault(item => item.Provider == config.Choice.Provider)
                ?? throw new InvalidOperationException($"No AI gateway for {config.Choice.Provider}.");
            var apiKey = (await _aiKeys.ResolveAsync(run.UserId, config.Choice.Key!.Id, cancellationToken)).Secret;
            string? folderId = null;
            var previous = (await _resume.ListLatestGenerationsAsync(run.UserId, run.ProfileId, cancellationToken))
                .Where(item => item.Succeeded && item.DriveFileId.Length > 0)
                .ToDictionary(item => item.ListingKey, item => new PreviousResume(item.Id, item.DriveFileId), StringComparer.Ordinal);

            foreach (var item in run.Items)
            {
                if (cancellationToken.IsCancellationRequested)
                {
                    break;
                }

                // A resumed run keeps what finished before the restart.
                if (item.State != "queued")
                {
                    continue;
                }

                // Daily spend limit: leave this and the remaining listings ungenerated (not failed), so the next run
                // after midnight picks them up.
                if (await _limits.GetAsync(run.UserId, config.Choice.Key!.Id, cancellationToken) is { Reached: true } limit)
                {
                    lock (run.Sync)
                    {
                        foreach (var waiting in run.Items.Where(waiting => waiting.State == "queued"))
                        {
                            waiting.State = "skipped";
                            waiting.Error = limit.Message;
                        }
                    }

                    break;
                }

                lock (run.Sync)
                {
                    item.State = "running";
                }

                item.Begin(StepPlan(config.Method));
                await _tracker.ItemChangedAsync(run, item);

                var generation = JobResumeGeneration.Create(
                    run.UserId,
                    run.ProfileId,
                    run.RunId,
                    item.ListingKey,
                    item.CompanyName,
                    item.Position,
                    item.Link,
                    config.Method,
                    config.Choice.Provider,
                    config.Choice.Model,
                    config.StyleId);
                var artifacts = new GenerationArtifacts();
                try
                {
                try
                {
                    folderId ??= await EnsureProfileFolderAsync(run.UserId, profile.Title, cancellationToken);
                    var (url, warning) = await GenerateOneAsync(
                        run,
                        profile,
                        config,
                        gateway,
                        apiKey,
                        item,
                        generation,
                        artifacts,
                        folderId,
                        previous.GetValueOrDefault(item.ListingKey),
                        cancellationToken);
                    item.Finish(succeeded: true);
                    lock (run.Sync)
                    {
                        item.State = "succeeded";
                        item.Url = url;
                        item.Error = warning;
                    }

                    await _tracker.ItemChangedAsync(run, item);
                }
                catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
                {
                    if (run.Cancellation.IsCancellationRequested)
                    {
                        item.Finish(succeeded: false, cancelled: true);
                        lock (run.Sync)
                        {
                            item.State = "skipped";
                            item.Error = JobResumeRunStates.CancelledError;
                        }
                    }
                    else
                    {
                        // The host is stopping: the item runs again when the run resumes after the restart.
                        lock (run.Sync)
                        {
                            item.Requeue();
                        }
                    }

                    break;
                }
                catch (Exception exception)
                {
                    var message = exception switch
                    {
                        ValidationFailedException or GoogleOAuthException or NotFoundException => exception.Message,
                        OperationCanceledException => "The AI request timed out. Try again, or pick a faster model.",
                        _ => "Unexpected error. See the server log."
                    };
                    _logger.LogWarning(
                        exception,
                        "Resume generation failed run={RunId} profile={ProfileId} company={Company}",
                        run.RunId,
                        run.ProfileId,
                        item.CompanyName);
                    item.Finish(succeeded: false, failure: message);
                    generation.Fail(message);
                    await _resume.AddGenerationAsync(generation, CancellationToken.None);
                    if (artifacts.Prompt is not null)
                    {
                        // Keep what was sent (and any reply) so a failure can be inspected from the pipeline.
                        generation.MarkPromptSaved();
                        await _resume.AddGenerationPromptAsync(artifacts.Prompt, CancellationToken.None);
                    }

                    await _resume.SaveChangesAsync(CancellationToken.None);
                    lock (run.Sync)
                    {
                        item.State = "failed";
                        item.Error = message;
                        run.LastError = message;
                    }

                    await _tracker.ItemChangedAsync(run, item);
                }
                }
                finally
                {
                    foreach (var (purpose, usage) in artifacts.Calls)
                    {
                        await _aiUsage.RecordAsync(
                            new AiUsageRecord(
                                run.UserId,
                                config.Choice.Key?.Id,
                                config.Choice.Provider,
                                config.Choice.Model,
                                AiUsageFeatures.Resume,
                                purpose,
                                run.ProfileId,
                                profile.Title,
                                $"{item.CompanyName} · {item.Position}",
                                usage.PromptTokens,
                                usage.CompletionTokens),
                            CancellationToken.None);
                    }
                }
            }
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogError(exception, "Resume generation run failed run={RunId}", run.RunId);
            FailRemaining(run, exception is ValidationFailedException or GoogleOAuthException or NotFoundException
                ? exception.Message
                : "Unexpected error. See the server log.");
        }
        catch (OperationCanceledException)
        {
        }
        finally
        {
            if (stoppingToken.IsCancellationRequested && !run.Cancellation.IsCancellationRequested)
            {
                // Host shutdown, not a user cancel: the stored run stays running and resumes after the restart.
                await _tracker.InterruptedAsync(run);
                _logger.LogInformation("Resume generation run interrupted by shutdown; it resumes on start run={RunId}", run.RunId);
            }
            else
            {
                await FinishRunAsync(run);
            }
        }
    }

    /// <summary>Ends the run (completed, or cancelled by the user), stores it, and writes the activity entry.</summary>
    private async Task FinishRunAsync(JobResumeRun run)
    {
        JobResumeRunStates.Finish(run, run.Cancellation.IsCancellationRequested);
        await _tracker.RunChangedAsync(run);
        int succeeded, failed;
        lock (run.Sync)
        {
            succeeded = run.Items.Count(item => item.State == "succeeded");
            failed = run.Items.Count(item => item.State == "failed");
        }

        _logger.LogInformation(
            "Resume generation run {State} run={RunId} succeeded={Succeeded} failed={Failed} items={Count}",
            run.State,
            run.RunId,
            succeeded,
            failed,
            run.Items.Count);
        try
        {
            await _activity.WriteAsync(
                run.UserId,
                "resume",
                "generate",
                $"Generated {succeeded} resume(s) on {run.ProfileTitle}",
                $"Resume generation with {run.Model}: {succeeded} succeeded, {failed} failed, {run.Items.Count - succeeded - failed} skipped.",
                CancellationToken.None);
        }
        catch (Exception exception)
        {
            _logger.LogWarning(exception, "Could not write resume generation activity run={RunId}", run.RunId);
        }
    }

    private async Task<(string Url, string? Warning)> GenerateOneAsync(
        JobResumeRun run,
        JobCatalogItem profile,
        ProfileConfig config,
        IAiJsonGateway gateway,
        string apiKey,
        JobResumeRunItem item,
        JobResumeGeneration generation,
        GenerationArtifacts artifacts,
        string folderId,
        PreviousResume? previous,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(item.Jd))
        {
            throw new ValidationFailedException("This listing has no JD to tailor the resume to.");
        }

        var jd = item.Jd.Length > MaxJdLength ? item.Jd[..MaxJdLength] : item.Jd;
        var (reply, finalStep, usageDetail) = config.Method == ResumeGenerationMethod.TwoStep
            ? await RunTwoStepAsync(config, gateway, apiKey, item, jd, generation, artifacts, cancellationToken)
            : await RunGenericAsync(config, gateway, apiKey, item, jd, generation, artifacts, cancellationToken);

        // The AI step ends once its reply reads as a resume, so a bad reply fails on that step.
        var document = ResumePayloadParser.Parse(reply);
        item.CompleteStep(finalStep, usageDetail);
        item.StartStep(StepPdf);
        document = document with
        {
            Meta = new ResumeMeta(
                document.Meta.TargetCompany.Length > 0 ? document.Meta.TargetCompany : item.CompanyName,
                document.Meta.Role.Length > 0 ? document.Meta.Role : item.Position)
        };
        var pdf = _renderer.Render(document, config.StyleId);
        item.CompleteStep(StepPdf, $"{pdf.Length / 1024:N0} KB");

        item.StartStep(StepUpload);
        var access = await _tokens.GetSheetAccessAsync(run.UserId, cancellationToken);
        var pdfName = FileName(document.Basics.FullName, item.CompanyName, item.Position);
        var uploaded = await _drive.UploadFileAsync(
            access.AccessToken,
            pdfName,
            "application/pdf",
            pdf,
            folderId,
            $"Resume for {item.CompanyName} - {item.Position}. Generated by Flexis.",
            cancellationToken);
        string? warning = null;
        try
        {
            await _drive.MakeFilePublicAsync(access.AccessToken, uploaded.FileId, cancellationToken);
        }
        catch (GoogleOAuthException exception)
        {
            warning = $"Uploaded, but Google Drive would not share it publicly: {exception.Message}";
        }

        item.CompleteStep(StepUpload, warning is null ? "Shared: anyone with the link" : "Uploaded, not shared");

        // Rows can move (Update compacts the tab), so find the listing again by key before writing.
        item.StartStep(StepSheet);
        var main = await RequireMainSheetAsync(access.AccessToken, profile, cancellationToken);
        var rows = await _sheets.ReadProfileListingRowsAsync(access.AccessToken, profile.SpreadsheetId, main.Name, cancellationToken);
        var target = rows.FirstOrDefault(row => row.RowNumber == item.RowNumber
                && JobFinancialRules.ListingKey(row.Listing) == item.ListingKey)
            ?? rows.FirstOrDefault(row => JobFinancialRules.ListingKey(row.Listing) == item.ListingKey);
        if (target is null)
        {
            warning = "Generated and uploaded, but the listing is no longer on the main tab, so the Download cell was not written.";
        }
        else
        {
            await _sheets.WriteListingDownloadAsync(
                access.AccessToken,
                profile.SpreadsheetId,
                main.SheetId,
                target.RowNumber,
                DirectDownloadUrl(uploaded.FileId),
                cancellationToken);
        }

        item.CompleteStep(StepSheet, target is null ? "Listing moved; link not written" : $"Download cell, row {target.RowNumber}");
        generation.Succeed(uploaded.FileId, uploaded.WebViewLink, warning);
        item.StartStep(StepSave);

        // The prompt file stays private (it holds the candidate's details); only the PDF is shared by link.
        try
        {
            var promptFile = await _drive.UploadFileAsync(
                access.AccessToken,
                $"{Path.GetFileNameWithoutExtension(pdfName)}_prompt.txt",
                "text/plain",
                Encoding.UTF8.GetBytes(PromptFileText(artifacts.Prompt!, item, generation)),
                folderId,
                $"Prompt sent to the AI and its reply for {item.CompanyName} - {item.Position}. Generated by Flexis.",
                CancellationToken.None);
            artifacts.Prompt!.RecordFile(promptFile.FileId, promptFile.WebViewLink);
        }
        catch (GoogleOAuthException exception)
        {
            _logger.LogInformation(exception, "Could not upload the prompt file for {Company}", item.CompanyName);
        }

        generation.MarkPromptSaved();
        await _resume.AddGenerationAsync(generation, CancellationToken.None);
        await _resume.AddGenerationPromptAsync(artifacts.Prompt!, CancellationToken.None);
        await _resume.SaveChangesAsync(CancellationToken.None);

        if (previous is not null && previous.DriveFileId != uploaded.FileId && target is not null)
        {
            var previousPromptFileId = await _resume.GetPromptDriveFileIdAsync(previous.GenerationId, CancellationToken.None);
            foreach (var fileId in new[] { previous.DriveFileId, previousPromptFileId })
            {
                if (string.IsNullOrWhiteSpace(fileId))
                {
                    continue;
                }

                try
                {
                    await _drive.TrashFileAsync(access.AccessToken, fileId, CancellationToken.None);
                }
                catch (GoogleOAuthException exception)
                {
                    _logger.LogInformation(exception, "Could not trash replaced resume file {FileId}", fileId);
                }
            }
        }

        item.CompleteStep(StepSave);
        return (uploaded.WebViewLink, warning);
    }

    private const string StepAi = "ai";
    private const string StepCareer = "career";
    private const string StepCareerParse = "career-parse";
    private const string StepResume = "resume";
    private const string StepPdf = "pdf";
    private const string StepUpload = "upload";
    private const string StepSheet = "sheet";
    private const string StepSave = "save";

    /// <summary>Steps shown live for one listing while it is generated.</summary>
    private static IEnumerable<(string Key, string Label)> StepPlan(ResumeGenerationMethod method)
    {
        if (method == ResumeGenerationMethod.TwoStep)
        {
            yield return (StepCareer, "Step 1: AI writes the career");
            yield return (StepCareerParse, "Reading the career");
            yield return (StepResume, "Step 2: AI writes the resume");
        }
        else
        {
            yield return (StepAi, "AI writes the resume");
        }

        yield return (StepPdf, "Rendering the PDF");
        yield return (StepUpload, "Uploading the PDF to Drive");
        yield return (StepSheet, "Writing the link to the sheet");
        yield return (StepSave, "Saving the prompt and reply");
    }

    private static string UsageDetail(OpenAiTokenUsage usage) =>
        $"{usage.PromptTokens:N0} in / {usage.CompletionTokens:N0} out tokens";

    /// <summary>Generic method: one request; returns the raw resume JSON reply.</summary>
    private static async Task<(string Reply, string FinalStep, string UsageDetail)> RunGenericAsync(
        ProfileConfig config,
        IAiJsonGateway gateway,
        string apiKey,
        JobResumeRunItem item,
        string jd,
        JobResumeGeneration generation,
        GenerationArtifacts artifacts,
        CancellationToken cancellationToken)
    {
        // A prompt with {${JD}$} is a complete template (its own rules and output format): fill it and send it
        // as is. Otherwise the prompt is the system prompt and Flexis adds the JD and its JSON format.
        var request = ResumeJsonFormat.HasJdPlaceholder(config.Prompt)
            ? new AiJsonRequest(
                apiKey,
                config.Choice.Model,
                ResumeJsonFormat.TemplateSystemPrompt,
                ResumeJsonFormat.FillTemplate(config.Prompt, item.CompanyName, item.Position, item.Link, jd),
                null,
                MaxOutputTokens)
            : new AiJsonRequest(
                apiKey,
                config.Choice.Model,
                config.Prompt,
                ResumeJsonFormat.BuildUserPrompt(item.CompanyName, item.Position, item.Link, jd),
                ResumeJsonFormat.Schema,
                MaxOutputTokens);
        artifacts.Prompt = JobResumeGenerationPrompt.Create(generation.Id, request.SystemPrompt, request.UserPrompt);
        item.StartStep(StepAi);
        var reply = await gateway.GenerateJsonAsync(request, cancellationToken);
        artifacts.Prompt.RecordResponse(reply.Text);
        artifacts.AddUsage(config.Choice.Model, reply.Usage, "Resume (one step)");
        artifacts.ApplyUsage(generation);
        return (reply.Text, StepAi, UsageDetail(reply.Usage));
    }

    /// <summary>
    /// Two step method. Step 1 fills {${JD}$} in the career prompt and reads the career list from the reply; step 2
    /// fills {${JD}$} and {${Career}$} (the career as text) in the resume prompt. Returns the raw resume JSON reply.
    /// Token use and cost cover both requests.
    /// </summary>
    private static async Task<(string Reply, string FinalStep, string UsageDetail)> RunTwoStepAsync(
        ProfileConfig config,
        IAiJsonGateway gateway,
        string apiKey,
        JobResumeRunItem item,
        string jd,
        JobResumeGeneration generation,
        GenerationArtifacts artifacts,
        CancellationToken cancellationToken)
    {
        var careerRequest = new AiJsonRequest(
            apiKey,
            config.Choice.Model,
            CareerFormat.SystemPrompt,
            ResumeJsonFormat.FillTemplate(config.CareerPrompt, item.CompanyName, item.Position, item.Link, jd),
            null,
            MaxOutputTokens);
        artifacts.Prompt = JobResumeGenerationPrompt.CreateCareerStep(generation.Id, careerRequest.SystemPrompt, careerRequest.UserPrompt);
        item.StartStep(StepCareer);
        var careerReply = await gateway.GenerateJsonAsync(careerRequest, cancellationToken);
        artifacts.AddUsage(config.Choice.Model, careerReply.Usage, "Resume step 1: career");
        artifacts.ApplyUsage(generation);
        // Saved before parsing so a reply that cannot be read can still be inspected from the pipeline.
        artifacts.Prompt.RecordCareer(careerReply.Text, string.Empty);
        item.CompleteStep(StepCareer, UsageDetail(careerReply.Usage));

        item.StartStep(StepCareerParse);
        var career = CareerFormat.Parse(careerReply.Text);
        var careerText = CareerFormat.ToText(career);
        artifacts.Prompt.RecordCareer(careerReply.Text, careerText);
        item.CompleteStep(StepCareerParse, career.Count == 1 ? "1 job found" : $"{career.Count} jobs found");

        // Career first, then the listing fields, so a JD that happens to contain {${Career}$} is left alone.
        var resumePrompt = ResumeJsonFormat.FillTemplate(
            CareerFormat.FillCareer(config.Prompt, careerText),
            item.CompanyName,
            item.Position,
            item.Link,
            jd);
        var resumeRequest = new AiJsonRequest(
            apiKey,
            config.Choice.Model,
            ResumeJsonFormat.TemplateSystemPrompt,
            resumePrompt,
            null,
            MaxOutputTokens);
        artifacts.Prompt.RecordResumeRequest(resumeRequest.SystemPrompt, resumeRequest.UserPrompt);
        item.StartStep(StepResume);
        var reply = await gateway.GenerateJsonAsync(resumeRequest, cancellationToken);
        artifacts.Prompt.RecordResponse(reply.Text);
        artifacts.AddUsage(config.Choice.Model, reply.Usage, "Resume step 2: resume");
        artifacts.ApplyUsage(generation);
        return (reply.Text, StepResume, UsageDetail(reply.Usage));
    }

    // The sheet's Download cell gets a link that downloads the PDF straight away; the app keeps the Drive viewer link.
    private static string DirectDownloadUrl(string fileId) =>
        $"https://drive.google.com/uc?export=download&id={Uri.EscapeDataString(fileId)}";

    /// <summary>Full prompt and AI reply saved for the latest attempt on one listing.</summary>
    public async Task<JobResumeContentDto> GetContentAsync(
        Guid userId,
        Guid profileId,
        string listingKey,
        CancellationToken cancellationToken)
    {
        await RequireProfileAsync(userId, profileId, cancellationToken);
        var found = await _resume.GetLatestPromptAsync(userId, profileId, listingKey ?? string.Empty, cancellationToken)
            ?? throw new NotFoundException("No saved prompt for this listing yet. Generate its resume first.");
        var (generation, prompt) = found;
        return new JobResumeContentDto(
            generation.CompanyName,
            generation.Position,
            generation.CreatedAt,
            generation.Succeeded,
            generation.Error.Length > 0 ? generation.Error : null,
            AiModelDefaults.Slug(generation.Provider),
            generation.Model,
            generation.StyleId,
            generation.PromptTokens,
            generation.CompletionTokens,
            generation.EstimatedCostUsd,
            prompt.SystemPrompt,
            prompt.UserPrompt,
            prompt.Response,
            generation.Url.Length > 0 ? generation.Url : null,
            prompt.DriveUrl.Length > 0 ? prompt.DriveUrl : null,
            JobResumeRules.MethodSlug(generation.Method),
            prompt.CareerPrompt.Length > 0 ? prompt.CareerPrompt : null,
            prompt.CareerPrompt.Length > 0 ? prompt.CareerResponse : null,
            prompt.CareerText.Length > 0 ? prompt.CareerText : null);
    }

    private static string PromptFileText(JobResumeGenerationPrompt prompt, JobResumeRunItem item, JobResumeGeneration generation)
    {
        var text = new StringBuilder();
        text.AppendLine($"Company: {item.CompanyName}");
        text.AppendLine($"Position: {item.Position}");
        text.AppendLine($"Link: {item.Link}");
        text.AppendLine($"Model: {generation.Model}");
        text.AppendLine($"Generated: {generation.CreatedAt:yyyy-MM-dd HH:mm} UTC");
        text.AppendLine();
        if (prompt.CareerPrompt.Length > 0)
        {
            text.AppendLine("===== STEP 1 PROMPT (career) =====");
            text.AppendLine(prompt.CareerPrompt);
            text.AppendLine();
            text.AppendLine("===== STEP 1 AI REPLY =====");
            text.AppendLine(prompt.CareerResponse);
            text.AppendLine();
            text.AppendLine("===== CAREER TEXT (put in place of {${Career}$}) =====");
            text.AppendLine(prompt.CareerText);
            text.AppendLine();
            text.AppendLine("===== STEP 2 =====");
        }

        text.AppendLine("===== SYSTEM PROMPT =====");
        text.AppendLine(prompt.SystemPrompt);
        text.AppendLine();
        text.AppendLine("===== PROMPT =====");
        text.AppendLine(prompt.UserPrompt);
        text.AppendLine();
        text.AppendLine("===== AI REPLY =====");
        text.AppendLine(prompt.Response);
        return text.ToString();
    }

    private sealed class GenerationArtifacts
    {
        private int _promptTokens;
        private int _completionTokens;
        private decimal _costUsd;

        public JobResumeGenerationPrompt? Prompt { get; set; }

        /// <summary>Each AI request of this listing (purpose, tokens), saved to the usage log when the listing ends.</summary>
        public List<(string Purpose, OpenAiTokenUsage Usage)> Calls { get; } = [];

        public void AddUsage(string model, OpenAiTokenUsage usage, string purpose)
        {
            Calls.Add((purpose, usage));
            _promptTokens += usage.PromptTokens;
            _completionTokens += usage.CompletionTokens;
            _costUsd += OpenAiTokenPricing.EstimateUsd(model, usage.PromptTokens, usage.CompletionTokens);
        }

        /// <summary>Totals so far, so a failed step 2 still records what step 1 cost.</summary>
        public void ApplyUsage(JobResumeGeneration generation) =>
            generation.RecordUsage(_promptTokens, _completionTokens, _costUsd);
    }

    private sealed record PreviousResume(Guid GenerationId, string DriveFileId);

    private async Task<string> EnsureProfileFolderAsync(Guid userId, string profileTitle, CancellationToken cancellationToken)
    {
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var folders = await _driveLayout.EnsureFoldersAsync(userId, access.AccessToken, cancellationToken);
        var resumes = await _drive.FindFolderAsync(access.AccessToken, FlexisDriveLayout.ResumesName, folders.RootFolderId, cancellationToken)
            ?? await _drive.CreateFolderAsync(
                access.AccessToken,
                FlexisDriveLayout.ResumesName,
                folders.RootFolderId,
                FlexisDriveLayout.ResumesDescription,
                cancellationToken);
        var name = FolderName(profileTitle);
        return await _drive.FindFolderAsync(access.AccessToken, name, resumes, cancellationToken)
            ?? await _drive.CreateFolderAsync(
                access.AccessToken,
                name,
                resumes,
                $"Generated resumes for profile {profileTitle}.",
                cancellationToken);
    }

    /// <summary>
    /// Why resumes can't be generated for this profile right now (missing prompt, API key or sheet), or null when ready.
    /// Cheap: no Google Sheets call.
    /// </summary>
    public async Task<string?> ReadinessAsync(Guid userId, Guid profileId, CancellationToken cancellationToken)
    {
        var profile = await _catalog.GetByIdAsync(userId, profileId, cancellationToken);
        if (profile is null || profile.Kind != JobCatalogKind.Profile)
        {
            return "Profile was not found.";
        }

        if (string.IsNullOrWhiteSpace(profile.SpreadsheetId))
        {
            return $"{profile.Title} has no Google Sheet.";
        }

        return (await ResolveConfigAsync(userId, profile, cancellationToken)).NotReadyReason;
    }

    private async Task<ProfileConfig> ResolveConfigAsync(
        Guid userId,
        JobCatalogItem profile,
        CancellationToken cancellationToken)
    {
        var settings = await _resume.GetProfileSettingsAsync(profile.Id, cancellationToken);
        var keys = await _aiKeys.ListOptionsAsync(userId, cancellationToken);
        var choice = AiModelDefaults.Resolve(settings?.ApiKeyId, settings?.Model, keys);
        var method = settings?.Method ?? ResumeGenerationMethod.Generic;
        var prompt = settings?.ActiveResumePrompt.Trim() ?? string.Empty;
        var careerPrompt = settings?.CareerPrompt.Trim() ?? string.Empty;
        var styleId = settings?.ResumeStyle is { } style && ResumeStyles.IsValid(style) ? style : ResumeStyles.DefaultStyleId;
        string? reason = null;
        if (method == ResumeGenerationMethod.TwoStep)
        {
            if (careerPrompt.Length == 0 || prompt.Length == 0)
            {
                reason = $"Add both Two step prompts for {profile.Title} on the Resume generation tab.";
            }
            else if (!ResumeJsonFormat.HasJdPlaceholder(careerPrompt))
            {
                reason = $"The step 1 (career) prompt for {profile.Title} needs {ResumeJsonFormat.JdPlaceholder} where the job description goes.";
            }
            else if (!CareerFormat.HasCareerPlaceholder(prompt))
            {
                reason = $"The step 2 (resume) prompt for {profile.Title} needs {CareerFormat.CareerPlaceholder} where the career goes.";
            }
        }
        else if (prompt.Length == 0)
        {
            reason = $"Add a Generic prompt for {profile.Title} on the Resume generation tab.";
        }

        if (reason is null && choice.Key is null)
        {
            reason = $"Assign an API key to {profile.Title} on Settings → API keys.";
        }

        return new ProfileConfig(method, prompt, careerPrompt, styleId, choice, reason);
    }

    private async Task<JobCatalogItem> RequireProfileAsync(Guid userId, Guid profileId, CancellationToken cancellationToken)
    {
        var profile = await _catalog.GetByIdAsync(userId, profileId, cancellationToken);
        if (profile is null || profile.Kind != JobCatalogKind.Profile)
        {
            throw new NotFoundException("Profile was not found.");
        }

        if (string.IsNullOrWhiteSpace(profile.SpreadsheetId))
        {
            throw new ValidationFailedException("This profile has no Google Sheet.");
        }

        return profile;
    }

    private async Task<SpreadsheetSheet> RequireMainSheetAsync(
        string accessToken,
        JobCatalogItem profile,
        CancellationToken cancellationToken)
    {
        var sheets = await _sheets.ListSheetsAsync(accessToken, profile.SpreadsheetId, cancellationToken);
        var mainName = JobCatalogRules.SheetTabName(profile.Title);
        return sheets.FirstOrDefault(sheet => sheet.Name == mainName)
            ?? throw new ValidationFailedException("This profile has no main Google Sheet tab.");
    }

    private static void FailRemaining(JobResumeRun run, string message)
    {
        lock (run.Sync)
        {
            foreach (var item in run.Items.Where(item => item.State is "queued" or "running"))
            {
                item.State = "failed";
                item.Error = message;
            }
        }
    }

    private static string Preview(string jd)
    {
        var trimmed = jd.Trim();
        return trimmed.Length <= JdPreviewLength ? trimmed : trimmed[..JdPreviewLength] + "…";
    }

    private static bool IsUrl(string value)
    {
        return Uri.TryCreate(value?.Trim(), UriKind.Absolute, out var uri)
            && (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
    }

    internal static string FileName(string fullName, string company, string position)
    {
        var parts = (fullName ?? string.Empty).Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var name = parts.Length switch
        {
            0 => "Resume",
            1 => parts[0],
            _ => $"{parts[0]}_{parts[^1]}"
        };
        var stem = string.Join('_', new[] { name, company, position }
            .Select(SafePart)
            .Where(part => part.Length > 0));
        if (stem.Length > 120)
        {
            stem = stem[..120];
        }

        return $"{(stem.Length == 0 ? "Resume" : stem)}.pdf";
    }

    private static string FolderName(string title)
    {
        var cleaned = title.Trim().Replace('/', '-').Replace('\\', '-');
        return cleaned.Length == 0 ? "Profile" : cleaned.Length > 100 ? cleaned[..100] : cleaned;
    }

    private static string SafePart(string value)
    {
        var builder = new StringBuilder();
        foreach (var c in (value ?? string.Empty).Trim())
        {
            builder.Append(char.IsLetterOrDigit(c) || c is '.' or '-' ? c : '_');
        }

        return MultipleUnderscores().Replace(builder.ToString(), "_").Trim('_');
    }

    [GeneratedRegex("_+")]
    private static partial Regex MultipleUnderscores();

    private sealed record ProfileConfig(
        ResumeGenerationMethod Method,
        string Prompt,
        string CareerPrompt,
        int StyleId,
        AiModelChoice Choice,
        string? NotReadyReason);
}
