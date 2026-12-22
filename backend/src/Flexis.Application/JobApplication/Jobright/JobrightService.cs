using System.Text.Json;
using System.Text.RegularExpressions;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Jobright;

/// <summary>
/// The jobright.ai fetch engine: saves the session and target, queues runs, and executes a run
/// (read the Recommended feed page by page, skip jobs already on the target tab, append the rest).
/// </summary>
public sealed partial class JobrightService
{
    public const int PageSize = 20;
    public const int MaxSessionLength = 20_000;

    /// <summary>
    /// Last-resort guard against an endless feed. Runs normally stop long before this: when New jobs per run
    /// is reached, when jobs get older than Posted within, or when the feed ends.
    /// </summary>
    private const int MaxPagesPerRun = 500;

    /// <summary>Pages in a row that must be entirely older than Posted within before a full-window run stops.</summary>
    private const int OldPagesToStop = 2;

    /// <summary>Jobs each full-window page re-reads from the page before, so a shifting feed never skips a job.</summary>
    private const int PageOverlap = 4;

    /// <summary>Write collected jobs to the sheet in batches of this size so a long run never loses its work.</summary>
    private const int SaveBatchSize = 100;

    /// <summary>Pause between feed pages, picked at random in this range so the pace looks like a person scrolling.</summary>
    private const int PageDelayMinMs = 3000;
    private const int PageDelayMaxMs = 5500;

    private readonly IJobrightConnectionRepository _connections;
    private readonly IJobrightGateway _jobright;
    private readonly IGoogleTokenProtector _protector;
    private readonly IJobCatalogRepository _items;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly JobrightRunRegistry _runs;
    private readonly JobApplicationActivity _activity;

    public JobrightService(
        IJobrightConnectionRepository connections,
        IJobrightGateway jobright,
        IGoogleTokenProtector protector,
        IJobCatalogRepository items,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        JobrightRunRegistry runs,
        JobApplicationActivity activity)
    {
        _connections = connections;
        _jobright = jobright;
        _protector = protector;
        _items = items;
        _tokens = tokens;
        _sheets = sheets;
        _runs = runs;
        _activity = activity;
    }

    public async Task<JobrightStatusDto> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        return await StatusAsync(userId, connection, cancellationToken);
    }

    public async Task<JobrightStatusDto> SaveSessionAsync(
        Guid userId,
        JobrightSessionRequest request,
        CancellationToken cancellationToken)
    {
        var session = NormalizeSession(request.Session);
        string filterName;
        try
        {
            filterName = await _jobright.GetActiveFilterNameAsync(session, cancellationToken);
        }
        catch (JobrightSessionExpiredException)
        {
            throw new ValidationFailedException(
                "jobright did not accept this session. Log in to jobright.ai again and copy a fresh cookie.");
        }
        catch (JobrightRequestException exception)
        {
            throw new ValidationFailedException($"Could not check the session with jobright: {exception.Message}");
        }

        var connection = await GetOrCreateAsync(userId, cancellationToken);
        connection.SetSession(_protector.Protect(session), filterName);
        await _connections.SaveChangesAsync(cancellationToken);
        return await StatusAsync(userId, connection, cancellationToken);
    }

    public async Task<JobrightStatusDto> CheckSessionAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is null || !connection.HasSession)
        {
            throw new ValidationFailedException("Paste your jobright session first.");
        }

        try
        {
            var filterName = await _jobright.GetActiveFilterNameAsync(
                _protector.Unprotect(connection.SessionProtected),
                cancellationToken);
            connection.MarkSessionChecked(true, filterName);
        }
        catch (JobrightSessionExpiredException)
        {
            connection.MarkSessionChecked(false, null);
        }
        catch (JobrightRequestException exception)
        {
            throw new ValidationFailedException($"Could not reach jobright: {exception.Message}");
        }

        await _connections.SaveChangesAsync(cancellationToken);
        return await StatusAsync(userId, connection, cancellationToken);
    }

    public async Task<JobrightStatusDto> ClearSessionAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is not null)
        {
            connection.ClearSession();
            await _connections.SaveChangesAsync(cancellationToken);
        }

        return await StatusAsync(userId, connection, cancellationToken);
    }

    public async Task<JobrightStatusDto> SaveSettingsAsync(
        Guid userId,
        JobrightSettingsRequest request,
        CancellationToken cancellationToken)
    {
        if (request.MaxNewJobs < JobrightConnection.MinNewJobs || request.MaxNewJobs > JobrightConnection.MaxNewJobsLimit)
        {
            throw new ValidationFailedException(
                $"New jobs per run must be between {JobrightConnection.MinNewJobs} and {JobrightConnection.MaxNewJobsLimit}.");
        }

        if (!JobrightConnection.AllowedIntervalHours.Contains(request.IntervalHours))
        {
            throw new ValidationFailedException("Choose a schedule from the list.");
        }

        Guid? sourceId = null;
        int? sheetId = null;
        var locationName = string.Empty;
        if (request.SourceId is { } requestedSource)
        {
            if (request.LocationSheetId is not { } requestedSheet)
            {
                throw new ValidationFailedException("Choose the location tab new jobs are added to.");
            }

            var source = await RequireSourceAsync(userId, requestedSource, cancellationToken);
            var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
            var tabs = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
            var tab = tabs.FirstOrDefault(item => item.SheetId == requestedSheet)
                ?? throw new NotFoundException("That location tab was not found on the source sheet.");
            sourceId = source.Id;
            sheetId = tab.SheetId;
            locationName = tab.Name;
        }

        var filters = request.Filters?.Normalized();
        var connection = await GetOrCreateAsync(userId, cancellationToken);
        connection.Configure(sourceId, sheetId, locationName, request.MaxNewJobs, request.IntervalHours);
        if (filters is not null)
        {
            connection.SetFilters(filters.ToJson());
            if (!filters.CatchUpShortfall)
            {
                connection.ClearCarryOver();
            }
        }
        await _connections.SaveChangesAsync(cancellationToken);
        return await StatusAsync(userId, connection, cancellationToken);
    }

    public async Task<JobrightStatusDto> RequestRunAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is null || !connection.HasSession)
        {
            throw new ValidationFailedException("Paste your jobright session first.");
        }

        if (!connection.HasTarget)
        {
            throw new ValidationFailedException("Choose the source and location tab first, then save.");
        }

        if (!_runs.TryQueue(userId, "manual"))
        {
            throw new ConflictException("A jobright fetch is already running.");
        }

        return await StatusAsync(userId, connection, cancellationToken);
    }

    /// <summary>Runs one queued fetch. Called by the background worker.</summary>
    public async Task ExecuteAsync(Guid userId, CancellationToken cancellationToken)
    {
        var progress = _runs.Get(userId) ?? new JobrightRunProgress("manual");
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is null || !connection.HasSession || !connection.HasTarget)
        {
            return;
        }

        var startedAt = DateTimeOffset.UtcNow;
        var catchUp = JobrightFilterSettings.FromJson(connection.FiltersJson).CatchUpShortfall;
        var target = connection.RunTarget(catchUp);
        var carried = target - connection.MaxNewJobs;
        progress.Target = target;
        try
        {
            var (added, location, stoppedBy) = await RunCoreAsync(userId, connection, progress, cancellationToken);
            var summary = (added == 0
                ? $"No new jobs added. Read {progress.Read}, {progress.Skipped} already on {location}"
                : $"Added {added} new job(s) to {location}. Read {progress.Read}, {progress.Skipped} already there")
                + (progress.Checked > 0 ? $", {progress.Checked} added before (row since removed)" : string.Empty)
                + (progress.Filtered > 0 ? $", {progress.Filtered} filtered out ({progress.ReasonSummary()})." : ".")
                + (progress.Note is { Length: > 0 } note ? $" {note}" : string.Empty)
                + (carried > 0 ? $" Catch-up: this run could add {target} ({connection.MaxNewJobs} + {carried} short from earlier runs)." : string.Empty);
            string status;
            string message;
            switch (stoppedBy)
            {
                case JobrightSessionExpiredException:
                    connection.MarkSessionChecked(false, null);
                    status = "partial";
                    message = $"{summary} Then jobright ended the session, so the run stopped early. Paste a fresh session to continue.";
                    break;
                case JobrightRequestException { Limited: true }:
                    connection.MarkSessionChecked(true, null);
                    status = "partial";
                    message = $"{summary} Then jobright stopped answering (too many pages in a short time), so the run stopped early. Your session is fine; the next run continues, or lower New jobs per run.";
                    break;
                case JobrightRequestException other:
                    connection.MarkSessionChecked(true, null);
                    status = "partial";
                    message = $"{summary} Then the run stopped early: {other.Message}";
                    break;
                default:
                    connection.MarkSessionChecked(true, null);
                    status = "ok";
                    message = summary;
                    break;
            }

            connection.RecordRun(startedAt, status, message, progress.Read, added, progress.Skipped);
            connection.SettleCarryOver(catchUp, target, connection.LastAdded);
            await _connections.SaveChangesAsync(cancellationToken);
            await LogRunAsync(userId, progress, startedAt, status, added, message);
        }
        catch (JobrightSessionExpiredException)
        {
            connection.MarkSessionChecked(false, null);
            connection.RecordRun(
                startedAt,
                "expired",
                "The jobright session expired. Log in to jobright.ai and paste a fresh session. Nothing was written.",
                progress.Read,
                0,
                progress.Skipped);
            connection.SettleCarryOver(catchUp, target, connection.LastAdded);
            await _connections.SaveChangesAsync(CancellationToken.None);
            await LogLastRunAsync(userId, progress, startedAt, connection);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            connection.RecordRun(
                startedAt,
                progress.Saved > 0 ? "partial" : "failed",
                progress.Saved > 0
                    ? $"Stopped because the server restarted. {progress.Saved} job(s) were already added to the sheet."
                    : "Stopped because the server restarted.",
                progress.Read,
                progress.Saved,
                progress.Skipped);
            connection.SettleCarryOver(catchUp, target, connection.LastAdded);
            await _connections.SaveChangesAsync(CancellationToken.None);
            await LogLastRunAsync(userId, progress, startedAt, connection);
            throw;
        }
        catch (JobrightRequestException exception) when (exception.Limited)
        {
            connection.RecordRun(
                startedAt,
                "failed",
                "jobright is not answering right now (too many requests). Your session is fine; try again in a while.",
                progress.Read,
                0,
                progress.Skipped);
            connection.SettleCarryOver(catchUp, target, connection.LastAdded);
            await _connections.SaveChangesAsync(CancellationToken.None);
            await LogLastRunAsync(userId, progress, startedAt, connection);
        }
        catch (Exception exception) when (exception is JobrightRequestException
            or GoogleOAuthException
            or ValidationFailedException
            or NotFoundException)
        {
            connection.RecordRun(
                startedAt,
                progress.Saved > 0 ? "partial" : "failed",
                progress.Saved > 0
                    ? $"{progress.Saved} job(s) were added, then the run stopped: {exception.Message}"
                    : exception.Message,
                progress.Read,
                progress.Saved,
                progress.Skipped);
            connection.SettleCarryOver(catchUp, target, connection.LastAdded);
            await _connections.SaveChangesAsync(CancellationToken.None);
            await LogLastRunAsync(userId, progress, startedAt, connection);
        }
    }

    private Task LogLastRunAsync(Guid userId, JobrightRunProgress progress, DateTimeOffset startedAt, JobrightConnection connection) =>
        LogRunAsync(userId, progress, startedAt, connection.LastRunStatus, connection.LastAdded, connection.LastRunMessage);

    /// <summary>
    /// One activity entry per run, success or not, so Automation → Sources can show the run history.
    /// The action carries the outcome: jobright-fetch (ok), jobright-fetch-partial, -failed or -expired.
    /// </summary>
    private async Task LogRunAsync(
        Guid userId,
        JobrightRunProgress progress,
        DateTimeOffset startedAt,
        string status,
        int added,
        string message)
    {
        var trigger = progress.Trigger;
        // Structured copy for Statistics → jobright (counts and filter reasons per run).
        await _connections.AddFetchRunAsync(
            JobrightFetchRun.Create(
                userId,
                startedAt,
                DateTimeOffset.UtcNow,
                trigger,
                status,
                progress.Read,
                added,
                progress.Skipped,
                progress.Filtered,
                JsonSerializer.Serialize(progress.ReasonCounts()),
                message),
            CancellationToken.None);
        var who = trigger == "schedule" ? "scheduled" : "manual";
        var what = status switch
        {
            "ok" => added == 1 ? "added 1 job" : $"added {added} jobs",
            "partial" => $"stopped early, added {added}",
            "expired" => "session expired",
            _ => "failed",
        };
        var action = status == "ok" ? "jobright-fetch" : $"jobright-fetch-{status}";
        await _activity.WriteAsync(userId, "sources", action, $"jobright ({who}): {what}", message, CancellationToken.None);
    }

    private async Task<(int Added, string Location, Exception? StoppedBy)> RunCoreAsync(
        Guid userId,
        JobrightConnection connection,
        JobrightRunProgress progress,
        CancellationToken cancellationToken)
    {
        progress.Message = "Opening the source sheet";
        var source = await RequireSourceAsync(userId, connection.SourceId!.Value, cancellationToken);
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var tabs = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
        var tab = tabs.FirstOrDefault(item => item.SheetId == connection.LocationSheetId)
            ?? throw new NotFoundException(
                $"The location tab \"{connection.LocationName}\" no longer exists on {source.Title}. Choose another tab.");
        if (!string.Equals(tab.Name, connection.LocationName, StringComparison.Ordinal))
        {
            connection.RenameLocation(tab.Name);
        }

        var location = $"{source.Title} · {tab.Name}";

        // Make sure the tab has the Added column before writing a fifth value per row.
        await _sheets.StampSourceRowsAsync(access.AccessToken, source.SpreadsheetId, tab.Name, DateTimeOffset.UtcNow, cancellationToken);
        var existing = await _sheets.ReadListingSheetRowsAsync(access.AccessToken, source.SpreadsheetId, tab.Name, cancellationToken);
        var seenLinks = new HashSet<string>(StringComparer.Ordinal);
        var seenRoles = new HashSet<string>(StringComparer.Ordinal);
        foreach (var row in existing)
        {
            if (LinkKey(row.Listing.Link) is { } link)
            {
                seenLinks.Add(link);
            }

            seenRoles.Add(RoleKey(row.Listing.CompanyName, row.Listing.Position));
        }

        var filter = new JobrightJobFilter(JobrightFilterSettings.FromJson(connection.FiltersJson), DateTimeOffset.UtcNow);
        var companiesInTab = new HashSet<string>(StringComparer.Ordinal);
        if (filter.OnePerCompany)
        {
            // Only companies added within the configured number of days block new jobs.
            var companyRows = await _sheets.ReadSourceCompaniesAsync(
                access.AccessToken,
                source.SpreadsheetId,
                tab.Name,
                cancellationToken);
            foreach (var row in companyRows)
            {
                if (filter.CountsForOnePerCompany(row.AddedAt))
                {
                    companiesInTab.Add(JobrightJobFilter.CompanyKey(row.Company));
                }
            }
        }

        var session = _protector.Unprotect(connection.SessionProtected);
        var fresh = new List<JobrightJob>();
        var freshByCompany = new Dictionary<string, int>(StringComparer.Ordinal);
        var seenJobIds = new HashSet<string>(StringComparer.Ordinal);
        var savedCompanies = new HashSet<string>(StringComparer.Ordinal);
        var saved = 0;
        Exception? stoppedBy = null;
        var reachedOldJobs = false;
        var hitPageLimit = false;

        // Full window: with "Most recent first" and a Posted within limit, every run reads the whole time window
        // (down to where jobs get too old). Nothing is skipped because an earlier run looked at it, so jobs jobright
        // adds late, reposts, and jobs a changed filter now lets through are all picked up.
        var fullWindow = filter.NewestFirst && filter.PostedWithinHours > 0;

        // Fetch history: only jobs a fetch ADDED to the sheet are remembered, so deleting a row doesn't bring the job
        // back. Rejected jobs are never remembered; they are checked again each run (a local check, no extra reads).
        // Without a time window the feed has no natural end, so the bookmark from the last run is used instead.
        var useHistory = filter.RememberChecked;
        var useBookmark = useHistory && filter.NewestFirst && !fullWindow;
        HashSet<string> history;
        if (useHistory)
        {
            progress.Message = "Loading fetch history";
            await _connections.DeleteSeenJobsAsync(
                userId,
                DateTimeOffset.UtcNow.AddDays(-filter.RememberDays),
                cancellationToken);
            history = await _connections.ListSeenJobIdsAsync(userId, cancellationToken);
        }
        else
        {
            history = new HashSet<string>(StringComparer.Ordinal);
        }

        // A changed jobright filter means a different list: the bookmark from the last run no longer marks where
        // "already read" starts, so read the whole feed this time (fetch history still skips checked jobs).
        var filterChanged = false;
        try
        {
            progress.Message = "Checking your jobright filter";
            var (filterName, fingerprint) = await _jobright.GetActiveFilterAsync(session, cancellationToken);
            filterChanged = connection.ObserveFilter(filterName, fingerprint);
            if (filterChanged)
            {
                connection.ClearScanAnchor();
            }
        }
        catch (JobrightRequestException)
        {
            // Not worth failing the run over; the bookmark is kept.
        }

        var historySaved = 0;
        var outOfOrder = 0;
        var inWindowAfterOld = 0;
        var oldPagesInARow = 0;
        DateTimeOffset? previousPublished = null;
        var anchorId = useBookmark ? connection.ScanAnchorJobId : string.Empty;
        var anchorDepth = connection.ScanAnchorDepth;
        var anchorComplete = connection.ScanComplete;
        var anchorFound = false;
        var caughtUp = false;
        var jumped = 0;
        var newAnchorId = string.Empty;
        var position = 0;
        var consumed = 0;

        async Task SavePendingAsync()
        {
            if (fresh.Count == saved)
            {
                return;
            }

            var batch = fresh.Skip(saved).ToArray();
            progress.Message = $"Adding {batch.Length} job(s) to {location}";
            await _sheets.AppendSourceRowsAsync(
                access.AccessToken,
                source.SpreadsheetId,
                tab.Name,
                batch.Select(job => new JobListingRow(job.Company, job.Position, job.Link, job.Jd)).ToArray(),
                DateTimeOffset.UtcNow,
                cancellationToken);
            saved = fresh.Count;
            progress.Saved = saved;

            // Saved rows can no longer be swapped for a better title, so later jobs from these companies are skipped.
            foreach (var key in freshByCompany.Keys)
            {
                savedCompanies.Add(key);
            }

            freshByCompany.Clear();
        }

        async Task CheckpointAsync()
        {
            await SavePendingAsync();
            if (useHistory && saved > historySaved)
            {
                // Only after the sheet write succeeded, so a failed write never hides jobs from the next run.
                await _connections.AddSeenJobsAsync(
                    userId,
                    fresh.Skip(historySaved).Take(saved - historySaved).Select(job => job.JobId).ToArray(),
                    DateTimeOffset.UtcNow,
                    cancellationToken);
                historySaved = saved;
            }
        }
        for (var page = 0; page < MaxPagesPerRun && fresh.Count < progress.Target; page++)
        {
            if (page > 0)
            {
                progress.Message = $"Waiting a moment before page {page + 1} (keeps jobright happy)";
                await Task.Delay(Random.Shared.Next(PageDelayMinMs, PageDelayMaxMs), cancellationToken);
            }

            progress.Message = $"Reading jobright page {page + 1} ({fresh.Count} of {progress.Target} found)";
            JobrightFeedPage result;
            try
            {
                result = await _jobright.ListRecommendedAsync(
                    session,
                    position,
                    PageSize,
                    page == 0,
                    filter.NewestFirst,
                    cancellationToken);
            }
            catch (Exception exception) when (page > 0
                && exception is JobrightRequestException or JobrightSessionExpiredException)
            {
                // Keep what was already collected instead of losing it.
                stoppedBy = exception;
                break;
            }

            if (result.RawCount == 0)
            {
                break;
            }

            if (page == 0 && result.Jobs.Count > 0)
            {
                newAnchorId = result.Jobs[0].JobId;
            }

            var jumpTo = -1;
            for (var slot = 0; slot < result.Jobs.Count; slot++)
            {
                var job = result.Jobs[slot];
                if (fresh.Count >= progress.Target)
                {
                    break;
                }

                consumed = position + slot + 1;
                if (!anchorFound && anchorId.Length > 0 && job.JobId == anchorId)
                {
                    anchorFound = true;
                    if (anchorComplete)
                    {
                        // Everything below this job was checked by earlier runs.
                        caughtUp = true;
                        consumed = position + slot + anchorDepth;
                        break;
                    }

                    // The last run stopped early (New jobs per run reached): continue where it stopped.
                    var resumeAt = position + slot + anchorDepth - (PageSize / 2);
                    if (resumeAt > position + PageSize)
                    {
                        jumpTo = resumeAt;
                    }
                }

                if (!seenJobIds.Add(job.JobId))
                {
                    // Pages overlap on purpose (see below), so the same job can come back once.
                    continue;
                }

                progress.Read++;
                if (job.Facts.PublishedAt is { } published)
                {
                    // Self-check of jobright's "most recent" order: a job clearly newer than the one before it.
                    if (previousPublished is { } before && published > before.AddMinutes(5))
                    {
                        outOfOrder++;
                    }

                    previousPublished = published;
                    if (oldPagesInARow > 0 && !filter.IsTooOld(job))
                    {
                        inWindowAfterOld++;
                    }
                }

                var linkKey = LinkKey(job.Link);
                var roleKey = RoleKey(job.Company, job.Position);
                if ((linkKey is not null && seenLinks.Contains(linkKey)) || seenRoles.Contains(roleKey))
                {
                    progress.Skipped++;
                    continue;
                }

                if (history.Contains(job.JobId))
                {
                    // Added by an earlier fetch and the row was removed since: don't add it back.
                    progress.Checked++;
                    continue;
                }

                if (filter.Check(job) is { } reason)
                {
                    progress.Reject(reason);
                    continue;
                }

                if (filter.OnePerCompany)
                {
                    var companyKey = JobrightJobFilter.CompanyKey(job.Company);
                    if (companyKey.Length > 0 && companiesInTab.Contains(companyKey))
                    {
                        progress.Reject(JobrightFilterReason.CompanyAlreadyInTab);
                        continue;
                    }

                    if (companyKey.Length > 0 && savedCompanies.Contains(companyKey))
                    {
                        progress.Reject(JobrightFilterReason.SameCompanyInRun);
                        continue;
                    }

                    if (companyKey.Length > 0 && freshByCompany.TryGetValue(companyKey, out var index))
                    {
                        // Keep the better title for this company (Preferred titles first, else jobright's order).
                        if (filter.PreferenceScore(job.Position) > filter.PreferenceScore(fresh[index].Position))
                        {
                            fresh[index] = job;
                            seenRoles.Add(roleKey);
                            if (linkKey is not null)
                            {
                                seenLinks.Add(linkKey);
                            }
                        }

                        progress.Reject(JobrightFilterReason.SameCompanyInRun);
                        continue;
                    }

                    if (companyKey.Length > 0)
                    {
                        freshByCompany[companyKey] = fresh.Count;
                    }
                }

                if (linkKey is not null)
                {
                    seenLinks.Add(linkKey);
                }

                seenRoles.Add(roleKey);
                fresh.Add(job);
                progress.Added = fresh.Count;
            }

            if (fresh.Count - saved >= SaveBatchSize)
            {
                await CheckpointAsync();
            }

            if (caughtUp)
            {
                break;
            }

            // Fallback when the bookmarked job left the feed: a whole page checked before means we caught up.
            if (useBookmark
                && anchorComplete
                && !anchorFound
                && result.Jobs.Count >= PageSize / 2
                && result.Jobs.All(job => history.Contains(job.JobId)))
            {
                caughtUp = true;
                break;
            }

            if (result.RawCount < PageSize)
            {
                break;
            }

            if (page == MaxPagesPerRun - 1 && fresh.Count < progress.Target)
            {
                hitPageLimit = true;
            }

            // Newest first: once whole pages are past the Posted within limit, later pages are older still. Two pages
            // in a row are required, so a few out-of-order jobs near the edge can't end the run early.
            if (filter.NewestFirst && result.Jobs.Count > 0 && result.Jobs.All(filter.IsTooOld))
            {
                oldPagesInARow++;
                if (oldPagesInARow >= OldPagesToStop)
                {
                    reachedOldJobs = true;
                    break;
                }
            }
            else
            {
                oldPagesInARow = 0;
            }

            if (jumpTo > 0)
            {
                jumped = jumpTo - (position + PageSize);
                position = jumpTo;
            }
            else
            {
                // The feed can shift while it is read (jobs removed above move everything up), so consecutive pages
                // overlap by a few jobs; duplicates are dropped by job id. Nothing slips between two pages.
                position += fullWindow ? PageSize - PageOverlap : PageSize;
            }
        }

        await CheckpointAsync();

        if (useBookmark && newAnchorId.Length > 0)
        {
            // Complete = this run went all the way down (caught up, age limit, or feed end), so the next run can
            // stop as soon as it reaches this run's top job.
            var complete = stoppedBy is null
                && !hitPageLimit
                && (caughtUp || reachedOldJobs || fresh.Count < progress.Target);
            connection.SetScanAnchor(newAnchorId, consumed, complete);
        }
        else if (!useBookmark)
        {
            connection.ClearScanAnchor();
        }

        if (caughtUp)
        {
            progress.Note = "Caught up with jobs checked in earlier runs.";
        }
        else if (reachedOldJobs)
        {
            progress.Note = $"Stopped at jobs older than {FormatHours(filter.PostedWithinHours)}.";
        }
        else if (hitPageLimit)
        {
            progress.Note = $"Stopped after {MaxPagesPerRun} pages ({MaxPagesPerRun * PageSize} jobs read), the per-run safety limit.";
        }
        else if (fresh.Count < progress.Target && stoppedBy is null)
        {
            progress.Note = "Reached the end of the jobright feed.";
        }

        if (fullWindow && stoppedBy is null && !hitPageLimit && fresh.Count < progress.Target)
        {
            progress.Note = $"{progress.Note} Read the whole {FormatHours(filter.PostedWithinHours)} window.".Trim();
        }

        if (outOfOrder > 0 || inWindowAfterOld > 0)
        {
            // Should stay 0; if not, jobright's "most recent" order isn't strict and the stop rule needs a wider margin.
            progress.Note = $"{progress.Note} Order check: {outOfOrder} job(s) out of time order, {inWindowAfterOld} in-window job(s) found after an all-old page.".Trim();
        }

        if (jumped > 0)
        {
            progress.Note = $"{progress.Note} Skipped about {jumped} jobs the last run already went through.".Trim();
        }

        if (filterChanged)
        {
            progress.Note = $"Your jobright filter changed, so this run read the feed from the top. {progress.Note}".Trim();
        }

        return (fresh.Count, location, stoppedBy);
    }

    private async Task<JobrightConnection> GetOrCreateAsync(Guid userId, CancellationToken cancellationToken)
    {
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is not null)
        {
            return connection;
        }

        connection = JobrightConnection.Create(userId);
        await _connections.AddAsync(connection, cancellationToken);
        return connection;
    }

    private async Task<JobCatalogItem> RequireSourceAsync(Guid userId, Guid sourceId, CancellationToken cancellationToken)
    {
        var item = await _items.GetByIdAsync(userId, sourceId, cancellationToken);
        if (item is null || item.Kind != JobCatalogKind.Source)
        {
            throw new NotFoundException("Source was not found.");
        }

        if (string.IsNullOrWhiteSpace(item.SpreadsheetId))
        {
            throw new ValidationFailedException("This source has no Google Sheet.");
        }

        return item;
    }

    private static string FormatHours(int hours)
    {
        return hours % 24 == 0 ? (hours == 24 ? "24 hours" : $"{hours / 24} days") : $"{hours} hours";
    }

    /// <summary>Accepts the Cookie header value, with or without a leading "cookie:".</summary>
    internal static string NormalizeSession(string? raw)
    {
        var text = (raw ?? string.Empty).Trim();
        if (text.StartsWith("cookie:", StringComparison.OrdinalIgnoreCase))
        {
            text = text["cookie:".Length..].Trim();
        }

        text = WhitespaceRun().Replace(text, " ");
        if (text.Length == 0)
        {
            throw new ValidationFailedException("Paste the cookie value from jobright.");
        }

        if (text.Length > MaxSessionLength || !text.Contains('='))
        {
            throw new ValidationFailedException(
                "That does not look like a cookie. Copy the value of the \"cookie\" request header (name=value; name=value…).");
        }

        return text;
    }

    private static string? LinkKey(string? link)
    {
        var text = (link ?? string.Empty).Trim();
        if (text.Length == 0)
        {
            return null;
        }

        var hash = text.IndexOf('#');
        if (hash >= 0)
        {
            text = text[..hash];
        }

        return text.TrimEnd('/').ToLowerInvariant();
    }

    private static string RoleKey(string? company, string? position)
    {
        static string Clean(string? value) => WhitespaceRun().Replace((value ?? string.Empty).Trim().ToLowerInvariant(), " ");
        return $"{Clean(company)}|{Clean(position)}";
    }

    /// <summary>Forgets every job earlier runs checked, so the next run looks at the whole feed again.</summary>
    public async Task<JobrightStatusDto> ClearHistoryAsync(Guid userId, CancellationToken cancellationToken)
    {
        if (_runs.Get(userId) is not null)
        {
            throw new ConflictException("A fetch is running. Clear the history after it finishes.");
        }

        await _connections.DeleteSeenJobsAsync(userId, null, cancellationToken);
        var connection = await _connections.GetAsync(userId, cancellationToken);
        if (connection is not null)
        {
            connection.ClearScanAnchor();
            await _connections.SaveChangesAsync(cancellationToken);
        }

        return await StatusAsync(userId, connection, cancellationToken);
    }

    private async Task<JobrightStatusDto> StatusAsync(
        Guid userId,
        JobrightConnection? connection,
        CancellationToken cancellationToken)
    {
        var dto = ToDto(connection, _runs.Get(userId));
        return connection is null
            ? dto
            : dto with { HistoryCount = await _connections.CountSeenJobsAsync(userId, cancellationToken) };
    }

    private JobrightStatusDto ToDto(JobrightConnection? connection, JobrightRunProgress? running)
    {
        if (connection is null)
        {
            return new JobrightStatusDto(
                false,
                "none",
                null,
                string.Empty,
                null,
                null,
                string.Empty,
                JobrightConnection.DefaultNewJobs,
                JobrightConnection.MaxNewJobsLimit,
                0,
                JobrightConnection.AllowedIntervalHours,
                null,
                null,
                running?.ToDto(),
                new JobrightFilterSettings(),
                new JobrightFilterSettings(),
                JobrightFilterSettings.PostedWithinOptions);
        }

        DateTimeOffset? nextRun = connection.IntervalHours > 0
            && connection.HasSession
            && connection.HasTarget
            && connection.SessionState == JobrightSessionState.Connected
            ? (connection.LastRunAt?.AddHours(connection.IntervalHours) ?? DateTimeOffset.UtcNow)
            : null;
        var lastRun = connection.LastRunAt is { } at
            ? new JobrightLastRunDto(
                at,
                connection.LastRunStatus,
                connection.LastRunMessage,
                connection.LastRead,
                connection.LastAdded,
                connection.LastSkipped)
            : null;
        return new JobrightStatusDto(
            connection.HasSession,
            connection.SessionState switch
            {
                JobrightSessionState.Connected => "connected",
                JobrightSessionState.Expired => "expired",
                _ => "none"
            },
            connection.SessionCheckedAt,
            connection.FilterName,
            connection.SourceId,
            connection.LocationSheetId,
            connection.LocationName,
            connection.MaxNewJobs,
            JobrightConnection.MaxNewJobsLimit,
            connection.IntervalHours,
            JobrightConnection.AllowedIntervalHours,
            nextRun,
            lastRun,
            running?.ToDto(),
            JobrightFilterSettings.FromJson(connection.FiltersJson),
            new JobrightFilterSettings(),
            JobrightFilterSettings.PostedWithinOptions,
            CarryOverJobs: connection.CarryOverJobs,
            NextRunTarget: connection.RunTarget(JobrightFilterSettings.FromJson(connection.FiltersJson).CatchUpShortfall));
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhitespaceRun();
}
