namespace Flexis.Application.JobApplication.Fetch.Engines;

/// <summary>
/// Himalayas (remote-only board). Without search terms: the whole feed newest first (cursor paging). With terms:
/// one newest-first search per term. Stops after two pages fully older than Posted within, at the feed end, or
/// at the page cap.
/// </summary>
public sealed class HimalayasEngine : IJobFetchEngine
{
    private const int OldPagesToStop = 2;
    private const int MaxPagesPerRun = 200;
    private const int MaxPagesPerTerm = 50;
    private const int PageDelayMinMs = 900;
    private const int PageDelayMaxMs = 1800;

    private readonly IHimalayasGateway _himalayas;

    public HimalayasEngine(IHimalayasGateway himalayas)
    {
        _himalayas = himalayas;
    }

    public string Key => FetchEngines.Himalayas;

    public async Task RunAsync(FetchEngineContext context, CancellationToken cancellationToken)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var pages = 0;
        var notes = new List<string>();
        try
        {
            var terms = context.Settings.KeywordList;
            if (terms.Count == 0)
            {
                string? cursor = null;
                var stop = await ReadAsync(
                    context,
                    seen,
                    async page =>
                    {
                        var result = await _himalayas.BrowseAsync(cursor, cancellationToken);
                        cursor = result.NextCursor;
                        return (result, cursor is null);
                    },
                    MaxPagesPerRun,
                    () => pages++,
                    cancellationToken);
                notes.Add(stop);
            }
            else
            {
                foreach (var term in terms)
                {
                    if (!context.WantsMore || pages >= MaxPagesPerRun)
                    {
                        break;
                    }

                    var stop = await ReadAsync(
                        context,
                        seen,
                        async page =>
                        {
                            var result = await _himalayas.SearchAsync(term, page, cancellationToken);
                            return (result, result.RawCount == 0);
                        },
                        Math.Min(MaxPagesPerTerm, MaxPagesPerRun - pages),
                        () => pages++,
                        cancellationToken);
                    notes.Add($"\"{term}\": {stop}");
                }
            }

            context.Progress.Status = "ok";
        }
        catch (JobBoardException exception) when (context.Progress.Read > 0)
        {
            context.Progress.Status = exception.Limited ? "limited" : "failed";
            notes.Add($"Then Himalayas stopped answering ({exception.Message}), so it stopped early.");
        }

        context.Progress.AddNote($"Read {pages} page(s). {string.Join(" ", notes)}".Trim());
    }

    private static async Task<string> ReadAsync(
        FetchEngineContext context,
        HashSet<string> seen,
        Func<int, Task<(HimalayasPage Page, bool Last)>> next,
        int maxPages,
        Action countPage,
        CancellationToken cancellationToken)
    {
        var oldPages = 0;
        for (var page = 1; page <= maxPages; page++)
        {
            if (!context.WantsMore)
            {
                return "Feed amount reached.";
            }

            if (page > 1)
            {
                await FetchPace.PauseAsync(PageDelayMinMs, PageDelayMaxMs, cancellationToken);
            }

            context.Say($"reading page {page} ({context.Pipeline.Count} of {context.Run.Target} found)");
            var (result, last) = await next(page);
            countPage();
            foreach (var job in result.Jobs)
            {
                if (!context.WantsMore)
                {
                    break;
                }

                if (seen.Add(job.ExternalId))
                {
                    context.Offer(job);
                }
            }

            await context.Pipeline.CheckpointIfNeededAsync(cancellationToken);
            if (result.Jobs.Count > 0 && result.Jobs.All(context.Filter.IsTooOld))
            {
                if (++oldPages >= OldPagesToStop)
                {
                    return $"Stopped at jobs older than {FetchFormat.Hours(context.Filter.PostedWithinHours)}.";
                }
            }
            else
            {
                oldPages = 0;
            }

            if (last || result.RawCount == 0)
            {
                return "Reached the end of the feed.";
            }
        }

        return $"Stopped after {maxPages} pages (per-run limit).";
    }
}
