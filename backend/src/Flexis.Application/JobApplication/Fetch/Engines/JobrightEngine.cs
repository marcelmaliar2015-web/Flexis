using Flexis.Application.Google;
using Flexis.Application.JobApplication.Jobright;

namespace Flexis.Application.JobApplication.Fetch.Engines;

/// <summary>
/// jobright.ai Recommended feed (ADR 044 behavior, unchanged): newest first; with a Posted within window every
/// run reads the whole window (stops after two pages fully older than it), pages overlap so a shifting feed never
/// skips a job; without a window a scan bookmark lets the next run stop where the last one caught up.
/// </summary>
public sealed class JobrightEngine : IJobFetchEngine
{
    public const int PageSize = 20;
    private const int MaxPagesPerRun = 500;
    private const int OldPagesToStop = 2;
    private const int PageOverlap = 4;
    private const int PageDelayMinMs = 3000;
    private const int PageDelayMaxMs = 5500;

    private readonly IJobrightConnectionRepository _connections;
    private readonly IJobrightGateway _jobright;
    private readonly IGoogleTokenProtector _protector;
    private readonly BoardLookupService _lookups;

    public JobrightEngine(IJobrightConnectionRepository connections, IJobrightGateway jobright, IGoogleTokenProtector protector, BoardLookupService lookups)
    {
        _connections = connections;
        _jobright = jobright;
        _protector = protector;
        _lookups = lookups;
    }

    public string Key => FetchEngines.Jobright;

    public async Task RunAsync(FetchEngineContext context, CancellationToken cancellationToken)
    {
        var progress = context.Progress;
        var connection = await _connections.GetAsync(context.UserId, cancellationToken);
        if (connection is null || !connection.HasSession)
        {
            progress.Status = "skipped";
            progress.AddNote("No jobright session. Paste one under Automation → Sources → Engines.");
            return;
        }

        var filter = context.Filter;
        var pipeline = context.Pipeline;
        var session = _protector.Unprotect(connection.SessionProtected);
        var fullWindow = filter.NewestFirst && filter.PostedWithinHours > 0;
        var useBookmark = filter.RememberChecked && filter.NewestFirst && !fullWindow && !context.Run.IsPreview;

        // Companies for the directory (Edit feed → jobright → Add companies): every fetched job, or the ones that fit.
        var sightings = new List<CompanySighting>();
        var filterChanged = false;
        try
        {
            context.Say("checking your jobright filter");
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

        var seenJobIds = new HashSet<string>(StringComparer.Ordinal);
        Exception? stoppedBy = null;
        var reachedOldJobs = false;
        var hitPageLimit = false;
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

        try
        {
            for (var page = 0; page < MaxPagesPerRun && context.WantsMore; page++)
            {
                if (page > 0)
                {
                    context.Say($"waiting a moment before page {page + 1}");
                    await FetchPace.PauseAsync(PageDelayMinMs, PageDelayMaxMs, cancellationToken);
                }

                context.Say($"reading page {page + 1} ({pipeline.Count} of {context.Run.Target} found)");
                JobrightFeedPage result;
                try
                {
                    result = await _jobright.ListRecommendedAsync(session, position, PageSize, page == 0, filter.NewestFirst, cancellationToken);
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
                    var raw = result.Jobs[slot];
                    if (!context.WantsMore)
                    {
                        break;
                    }

                    consumed = position + slot + 1;
                    if (!anchorFound && anchorId.Length > 0 && raw.JobId == anchorId)
                    {
                        anchorFound = true;
                        if (anchorComplete)
                        {
                            caughtUp = true;
                            consumed = position + slot + anchorDepth;
                            break;
                        }

                        var resumeAt = position + slot + anchorDepth - (PageSize / 2);
                        if (resumeAt > position + PageSize)
                        {
                            jumpTo = resumeAt;
                        }
                    }

                    if (!seenJobIds.Add(raw.JobId))
                    {
                        continue;
                    }

                    var job = ToFetched(raw);
                    if (job.Facts.PublishedAt is { } published)
                    {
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

                    if (context.WantsCompanyOf(job))
                    {
                        sightings.Add(new CompanySighting(job.Company, job.Position, job.Link, null));
                    }

                    context.Offer(job);
                }

                await pipeline.CheckpointIfNeededAsync(cancellationToken);
                if (caughtUp)
                {
                    break;
                }

                if (useBookmark
                    && anchorComplete
                    && !anchorFound
                    && result.Jobs.Count >= PageSize / 2
                    && result.Jobs.All(job => pipeline.WasAddedBefore(ToFetched(job))))
                {
                    caughtUp = true;
                    break;
                }

                if (result.RawCount < PageSize)
                {
                    break;
                }

                if (page == MaxPagesPerRun - 1 && context.WantsMore)
                {
                    hitPageLimit = true;
                }

                if (filter.NewestFirst && result.Jobs.Count > 0 && result.Jobs.All(job => filter.IsTooOld(job.Facts.PublishedAt)))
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
                    position += fullWindow ? PageSize - PageOverlap : PageSize;
                }
            }
        }
        catch (JobrightSessionExpiredException)
        {
            connection.MarkSessionChecked(false, null);
            await _connections.SaveChangesAsync(CancellationToken.None);
            await context.CollectCompaniesAsync(_lookups, sightings, CancellationToken.None);
            throw;
        }

        await context.CollectCompaniesAsync(_lookups, sightings, cancellationToken);
        if (useBookmark && newAnchorId.Length > 0)
        {
            var complete = stoppedBy is null && !hitPageLimit && (caughtUp || reachedOldJobs || context.WantsMore);
            connection.SetScanAnchor(newAnchorId, consumed, complete);
        }
        else if (!useBookmark && !context.Run.IsPreview)
        {
            connection.ClearScanAnchor();
        }

        if (filterChanged)
        {
            progress.AddNote("Your jobright filter changed, so this run read the feed from the top.");
        }

        if (caughtUp)
        {
            progress.AddNote("Caught up with jobs checked in earlier runs.");
        }
        else if (reachedOldJobs)
        {
            progress.AddNote($"Stopped at jobs older than {FetchFormat.Hours(filter.PostedWithinHours)}.");
        }
        else if (hitPageLimit)
        {
            progress.AddNote($"Stopped after {MaxPagesPerRun} pages, the per-run safety limit.");
        }
        else if (context.WantsMore && stoppedBy is null)
        {
            progress.AddNote("Reached the end of the jobright feed.");
        }

        if (outOfOrder > 0 || inWindowAfterOld > 0)
        {
            progress.AddNote($"Order check: {outOfOrder} job(s) out of time order, {inWindowAfterOld} in-window job(s) after an all-old page.");
        }

        if (jumped > 0)
        {
            progress.AddNote($"Skipped about {jumped} jobs the last run already went through.");
        }

        switch (stoppedBy)
        {
            case JobrightSessionExpiredException:
                connection.MarkSessionChecked(false, null);
                progress.Status = "expired";
                progress.AddNote("Then jobright ended the session, so it stopped early. Paste a fresh session.");
                break;
            case JobrightRequestException { Limited: true }:
                connection.MarkSessionChecked(true, null);
                progress.Status = "limited";
                progress.AddNote("Then jobright stopped answering (too many pages in a short time), so it stopped early.");
                break;
            case JobrightRequestException other:
                connection.MarkSessionChecked(true, null);
                progress.Status = "failed";
                progress.AddNote($"Then it stopped early: {other.Message}");
                break;
            default:
                connection.MarkSessionChecked(true, null);
                progress.Status = "ok";
                break;
        }

        await _connections.SaveChangesAsync(CancellationToken.None);
    }

    internal static FetchedJob ToFetched(JobrightJob job) => new(
        FetchEngines.Jobright,
        job.JobId,
        job.Company,
        job.Position,
        job.Link,
        job.Jd,
        new FetchedJobFacts(
            job.Facts.IsRemote,
            job.Facts.PublishedAt,
            job.Facts.Tags,
            job.Facts.ClearanceRequired,
            job.Facts.CitizenOnly,
            job.Facts.WorkAuthRequired));
}

internal static class FetchFormat
{
    public static string Hours(int hours) =>
        hours % 24 == 0 ? (hours == 24 ? "24 hours" : $"{hours / 24} days") : $"{hours} hours";
}
