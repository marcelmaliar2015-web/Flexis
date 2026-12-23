using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch.Engines;

/// <summary>
/// Greenhouse, Lever and Ashby: reads every enabled board of the provider in the company directory (four at a
/// time), drops jobs that fail the cheap checks (remote, age, location, title, company, duplicates, history),
/// fetches the full posting only for the rest when the provider needs it, then offers them newest first.
/// </summary>
public sealed class CompanyBoardEngine : IJobFetchEngine
{
    private const int Parallelism = 6;
    private const int DetailDelayMinMs = 150;
    private const int DetailDelayMaxMs = 400;

    private readonly IJobBoardGateway _gateway;
    private readonly IJobFetchRepository _repository;

    public CompanyBoardEngine(IJobBoardGateway gateway, IJobFetchRepository repository)
    {
        _gateway = gateway;
        _repository = repository;
    }

    public string Key => _gateway.Provider;

    public async Task RunAsync(FetchEngineContext context, CancellationToken cancellationToken)
    {
        var name = FetchEngines.Name(Key);
        var boards = (await _repository.ListBoardsAsync(context.UserId, cancellationToken))
            .Where(board => board.Provider == Key && board.Enabled)
            .ToArray();
        if (boards.Length == 0)
        {
            context.Progress.Status = "skipped";
            context.Progress.AddNote($"No {name} boards in the company directory.");
            return;
        }

        // Skip companies that only hire outside this feed's locations, or had no open jobs, until their recheck is due.
        var now = DateTimeOffset.UtcNow;
        var skipped = boards
            .Select(board => BoardRegions.SkipReason(board.LastCheckedAt, board.LastStatus, board.LastJobCount, board.RemoteRegions, context.Filter, now))
            .ToArray();
        var elsewhere = skipped.Count(reason => reason == "elsewhere");
        var empty = skipped.Count(reason => reason == "empty");
        var all = boards.Length;
        var skippedElsewhere = boards.Where((_, index) => skipped[index] == "elsewhere").ToArray();
        boards = boards.Where((_, index) => skipped[index] is null).ToArray();

        context.Say($"reading {boards.Length} of {all} company boards");
        var results = new (JobFetchBoard Board, IReadOnlyList<FetchedJob> Jobs, string Status)[boards.Length];
        using var gate = new SemaphoreSlim(Parallelism);
        var done = 0;
        await Task.WhenAll(boards.Select(async (board, index) =>
        {
            await gate.WaitAsync(cancellationToken);
            try
            {
                var jobs = await _gateway.ListAsync(board.Token, board.CompanyName, cancellationToken);
                results[index] = (board, jobs, "ok");
            }
            catch (JobBoardException exception)
            {
                results[index] = (board, [], exception.NotFound ? "not-found" : "error");
            }
            catch (HttpRequestException)
            {
                results[index] = (board, [], "error");
            }
            catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                results[index] = (board, [], "error");
            }
            finally
            {
                gate.Release();
                context.Say($"read {Interlocked.Increment(ref done)} of {boards.Length} company boards");
            }
        }));

        if (!context.Run.IsPreview)
        {
            // Per feed: how many open jobs fit this feed (any age / posted within the window), to spot inactive companies.
            var stats = await _repository.ListBoardFeedStatsAsync(context.Feed.Id, cancellationToken);
            async Task<JobFetchBoardFeedStat> StatFor(JobFetchBoard board)
            {
                if (!stats.TryGetValue(board.Id, out var stat))
                {
                    stat = JobFetchBoardFeedStat.Create(context.UserId, context.Feed.Id, board.Id, now);
                    stats[board.Id] = stat;
                    await _repository.AddBoardFeedStatAsync(stat, cancellationToken);
                }

                return stat;
            }

            foreach (var (board, jobs, status) in results.Where(result => result.Status == "ok"))
            {
                (await StatFor(board)).RecordRead(
                    now,
                    jobs.Count,
                    jobs.Count(context.Filter.FitsIgnoringAge),
                    jobs.Count(job => context.Filter.Check(job, light: true) is null));
            }

            foreach (var board in skippedElsewhere)
            {
                (await StatFor(board)).RecordOutOfRegion(board.LastCheckedAt ?? now, board.LastJobCount);
            }

            foreach (var (board, jobs, status) in results)
            {
                board.RecordRead(now, status, jobs.Count);
                if (status == "ok")
                {
                    board.SetRemoteRegions(BoardRegions.Summarize(jobs));
                }

                if (status == "ok" && board.CompanyName.Length == 0)
                {
                    board.SetCompanyName(jobs.Select(job => job.Company).FirstOrDefault(company => company.Length > 0) ?? string.Empty);
                }
            }

            await _repository.SaveChangesAsync(cancellationToken);
        }

        // Cheap checks first: only survivors cost a request for the full posting.
        var candidates = new List<(FetchedJob Job, string Token)>();
        foreach (var (job, token) in results.SelectMany(result => result.Jobs.Select(job => (job, result.Board.Token))))
        {
            context.Pipeline.CountRead(context.Progress);
            if (context.Pipeline.IsDuplicate(job))
            {
                context.Pipeline.CountSkipped(context.Progress);
            }
            else if (context.Pipeline.WasAddedBefore(job))
            {
                context.Pipeline.CountAddedBefore(context.Progress);
            }
            else if (context.Filter.Check(job, light: true) is { } reason)
            {
                context.Pipeline.Reject(context.Progress, reason);
            }
            else
            {
                candidates.Add((job, token));
            }
        }

        var detailFailures = 0;
        var position = 0;
        foreach (var (candidate, token) in candidates.OrderByDescending(item => item.Job.Facts.PublishedAt ?? DateTimeOffset.MinValue))
        {
            if (!context.WantsMore)
            {
                break;
            }

            position++;
            var job = candidate;
            if (_gateway.NeedsDetail)
            {
                context.Say($"reading posting {position} of {candidates.Count} ({context.Pipeline.Count} of {context.Run.Target} found)");
                await FetchPace.PauseAsync(DetailDelayMinMs, DetailDelayMaxMs, cancellationToken);
                try
                {
                    job = await _gateway.CompleteAsync(token, candidate, cancellationToken);
                }
                catch (Exception exception) when (exception is JobBoardException or HttpRequestException
                    || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
                {
                    detailFailures++;
                    continue;
                }
            }

            context.Offer(job, counted: true);
            await context.Pipeline.CheckpointIfNeededAsync(cancellationToken);
        }

        var ok = results.Count(result => result.Status == "ok");
        var missing = results.Count(result => result.Status == "not-found");
        var failed = results.Count(result => result.Status == "error");
        context.Progress.Status = boards.Length > 0 && ok == 0 ? "failed" : "ok";
        context.Progress.AddNote(
            $"Read {ok} of {boards.Length} boards ({results.Sum(result => result.Jobs.Count)} open jobs)"
            + (elsewhere + empty > 0
                ? $"; skipped {elsewhere + empty} of {all} until their recheck ({(elsewhere > 0 ? $"{elsewhere} only hire outside this feed's locations, daily" : string.Empty)}{(elsewhere > 0 && empty > 0 ? "; " : string.Empty)}{(empty > 0 ? $"{empty} had no open jobs, every 12 h" : string.Empty)})"
                : string.Empty)
            + (missing > 0 ? $", {missing} not found" : string.Empty)
            + (failed > 0 ? $", {failed} did not answer" : string.Empty)
            + $"; {candidates.Count} passed the quick checks."
            + (detailFailures > 0 ? $" {detailFailures} posting(s) could not be opened." : string.Empty));
    }
}
