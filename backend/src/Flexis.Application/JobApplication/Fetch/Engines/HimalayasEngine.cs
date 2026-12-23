using System.Text.RegularExpressions;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch.Engines;

/// <summary>
/// Himalayas (remote-only board). Without search terms: the whole feed newest first (cursor paging). With terms:
/// one newest-first search per term. Stops after two pages fully older than Posted within, at the feed end, or
/// at the page cap.
/// </summary>
public sealed partial class HimalayasEngine : IJobFetchEngine
{
    /// <summary>Companies looked up on Greenhouse / Lever / Ashby per run (each lookup is a few quick requests).</summary>
    private const int MaxLookupsPerRun = 10;

    /// <summary>A company with no board found is looked up again after this long.</summary>
    private static readonly TimeSpan LookupRetry = TimeSpan.FromDays(30);

    private const int OldPagesToStop = 2;
    private const int MaxPagesPerRun = 200;
    private const int MaxPagesPerTerm = 50;
    private const int PageDelayMinMs = 900;
    private const int PageDelayMaxMs = 1800;

    private readonly IHimalayasGateway _himalayas;
    private readonly IReadOnlyList<IJobBoardGateway> _boards;
    private readonly IJobFetchRepository _repository;

    public HimalayasEngine(IHimalayasGateway himalayas, IEnumerable<IJobBoardGateway> boards, IJobFetchRepository repository)
    {
        _himalayas = himalayas;
        _boards = boards.ToArray();
        _repository = repository;
    }

    [GeneratedRegex(@"himalayas\.app/companies/([a-z0-9-]+)/jobs/", RegexOptions.IgnoreCase)]
    private static partial Regex CompanySlug();

    public string Key => FetchEngines.Himalayas;

    public async Task RunAsync(FetchEngineContext context, CancellationToken cancellationToken)
    {
        var seen = new HashSet<string>(StringComparer.Ordinal);
        // Companies with jobs this preset could want (location, role, age): candidates for the company directory.
        var companies = new Dictionary<string, (string Company, List<string> Titles)>(StringComparer.Ordinal);
        void Consider(FetchedJob job)
        {
            if (CompanySlug().Match(job.ExternalId) is not { Success: true } match || context.Filter.Check(job, light: true) is not null)
            {
                return;
            }

            var slug = match.Groups[1].Value.ToLowerInvariant();
            if (!companies.TryGetValue(slug, out var entry))
            {
                entry = (job.Company, []);
                companies[slug] = entry;
            }

            entry.Titles.Add(job.Position);
        }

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
                    Consider,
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
                        Consider,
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
        if (!context.Run.IsPreview && companies.Count > 0)
        {
            try
            {
                if (await LearnBoardsAsync(context, companies, cancellationToken) is { Length: > 0 } learned)
                {
                    context.Progress.AddNote(learned);
                }
            }
            catch (Exception exception) when (exception is JobBoardException or HttpRequestException
                || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
            {
                // Lookups are a bonus; the run's jobs are already in.
            }
        }
    }

    /// <summary>
    /// Looks up companies seen on Himalayas on Greenhouse, Lever and Ashby (by their Himalayas name) and adds the
    /// boards whose open jobs include one of the same titles, so the board engines read them from now on.
    /// </summary>
    private async Task<string> LearnBoardsAsync(
        FetchEngineContext context,
        Dictionary<string, (string Company, List<string> Titles)> companies,
        CancellationToken cancellationToken)
    {
        var userId = context.UserId;
        var boards = await _repository.ListBoardsAsync(userId, cancellationToken);
        var known = boards
            .Select(board => $"{board.Provider}:{board.Token.ToLowerInvariant()}")
            .ToHashSet(StringComparer.Ordinal);
        var knownCompanies = boards
            .Select(board => FetchKeys.CompanyKey(board.CompanyName))
            .Where(key => key.Length > 0)
            .ToHashSet(StringComparer.Ordinal);
        var probes = await _repository.ListProbesAsync(userId, companies.Keys.ToArray(), cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var due = companies
            .Where(item => !knownCompanies.Contains(FetchKeys.CompanyKey(item.Value.Company)))
            .Where(item => !probes.TryGetValue(item.Key, out var probe) || (!probe.Found && now - probe.CheckedAt > LookupRetry))
            .Take(MaxLookupsPerRun)
            .ToArray();
        var added = new List<string>();
        foreach (var (slug, (company, titles)) in due)
        {
            context.Say($"looking up {company} on Greenhouse, Lever and Ashby");
            var wanted = titles.Select(FetchKeys.TitleKey).Where(key => key.Length > 0).ToHashSet(StringComparer.Ordinal);
            (string Provider, string Token)? found = null;
            foreach (var token in new[] { slug, slug.Replace("-", string.Empty, StringComparison.Ordinal) }.Distinct(StringComparer.Ordinal))
            {
                foreach (var gateway in _boards)
                {
                    if (found is not null || known.Contains($"{gateway.Provider}:{token}"))
                    {
                        continue;
                    }

                    await FetchPace.PauseAsync(150, 400, cancellationToken);
                    IReadOnlyList<FetchedJob> jobs;
                    try
                    {
                        jobs = await gateway.ListAsync(token, company, cancellationToken);
                    }
                    catch (JobBoardException)
                    {
                        continue;
                    }

                    if (jobs.Any(job => SameTitle(FetchKeys.TitleKey(job.Position), wanted)))
                    {
                        found = (gateway.Provider, token);
                        var board = JobFetchBoard.Create(userId, gateway.Provider, token, company, "himalayas");
                        board.RecordRead(now, "ok", jobs.Count);
                        board.SetRemoteRegions(BoardRegions.Summarize(jobs));
                        await _repository.AddBoardAsync(board, cancellationToken);
                        known.Add($"{gateway.Provider}:{token}");
                        added.Add($"{company} ({FetchEngines.Name(gateway.Provider)})");
                    }
                }
            }

            if (probes.TryGetValue(slug, out var existing))
            {
                existing.Record(found is not null, now);
            }
            else
            {
                await _repository.AddProbeAsync(JobFetchBoardProbe.Create(userId, slug, found is not null, now), cancellationToken);
            }
        }

        await _repository.SaveChangesAsync(cancellationToken);
        return due.Length == 0
            ? string.Empty
            : $"Looked up {due.Length} compan{(due.Length == 1 ? "y" : "ies")} on Greenhouse, Lever and Ashby"
                + (added.Count > 0 ? $"; added {string.Join(", ", added)} to the company directory." : "; none had a board there.");
    }

    private static bool SameTitle(string title, IReadOnlySet<string> wanted) =>
        title.Length > 0 && (wanted.Contains(title) || wanted.Any(other => other.Length >= 8 && (title.Contains(other, StringComparison.Ordinal) || other.Contains(title, StringComparison.Ordinal))));

    private static async Task<string> ReadAsync(
        FetchEngineContext context,
        HashSet<string> seen,
        Action<FetchedJob> consider,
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
                    consider(job);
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
