using System.Text.RegularExpressions;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>A company seen in a fetched job: name, one title, the job link and (Himalayas) the company slug.</summary>
public sealed record CompanySighting(string Company, string Title, string Link, string? Slug);

/// <summary>
/// Grows the company directory from what feeds fetch. At the end of a run the engine hands over the companies it
/// saw: jobs that link straight to a Greenhouse / Lever / Ashby board add that board at once; the other companies
/// are queued. A background worker works through the queue (no per-run cap): it tries likely board names on each
/// provider and adds a board only when one of the company's job titles is open there.
/// </summary>
public sealed partial class BoardLookupService
{
    /// <summary>A company with no board found is queued again after this long.</summary>
    public static readonly TimeSpan RetryMisses = TimeSpan.FromDays(30);

    private const int MaxTitlesPerCompany = 8;

    private readonly IJobFetchRepository _repository;
    private readonly IReadOnlyList<IJobBoardGateway> _gateways;

    public BoardLookupService(IJobFetchRepository repository, IEnumerable<IJobBoardGateway> gateways)
    {
        _repository = repository;
        _gateways = gateways.ToArray();
    }

    [GeneratedRegex("[^a-z0-9]+")]
    private static partial Regex NonAlphanumeric();

    /// <summary>Likely board tokens for a company: the provider slug, "acmecorp", "acme-corp".</summary>
    public static IReadOnlyList<string> Candidates(string company, string? slug)
    {
        var key = FetchKeys.CompanyKey(company);
        var list = new List<string>();
        if (!string.IsNullOrWhiteSpace(slug))
        {
            list.Add(slug.Trim().ToLowerInvariant());
        }

        var joined = NonAlphanumeric().Replace(key, string.Empty);
        var hyphen = NonAlphanumeric().Replace(key, "-").Trim('-');
        list.Add(joined);
        list.Add(hyphen);
        return list.Where(token => token.Length >= 2).Distinct(StringComparer.Ordinal).Take(3).ToArray();
    }

    public static bool SameTitle(string title, IReadOnlyCollection<string> wanted) =>
        title.Length > 0 && (wanted.Contains(title) || wanted.Any(other => other.Length >= 8 && (title.Contains(other, StringComparison.Ordinal) || other.Contains(title, StringComparison.Ordinal))));

    /// <summary>Adds boards linked directly, queues the rest. Returns (boards added, companies queued).</summary>
    public async Task<(int BoardsAdded, int Queued)> CollectAsync(
        Guid userId,
        string source,
        IReadOnlyCollection<CompanySighting> sightings,
        CancellationToken cancellationToken)
    {
        if (sightings.Count == 0)
        {
            return (0, 0);
        }

        var boards = await _repository.ListBoardsAsync(userId, cancellationToken);
        var known = boards.Select(board => $"{board.Provider}:{board.Token.ToLowerInvariant()}").ToHashSet(StringComparer.Ordinal);
        var knownCompanies = boards.Select(board => FetchKeys.CompanyKey(board.CompanyName)).Where(key => key.Length > 0).ToHashSet(StringComparer.Ordinal);
        var providers = _gateways.Select(gateway => gateway.Provider).ToHashSet(StringComparer.Ordinal);
        var added = 0;
        var toQueue = new Dictionary<string, (string Company, List<CompanySighting> Seen)>(StringComparer.Ordinal);
        foreach (var group in sightings.GroupBy(item => FetchKeys.CompanyKey(item.Company)).Where(group => group.Key.Length > 0))
        {
            var direct = group
                .Select(item => FetchKeys.Board(item.Link))
                .FirstOrDefault(board => board is { } found && providers.Contains(found.Provider));
            if (direct is { } board)
            {
                var boardKey = $"{board.Provider}:{board.Token.ToLowerInvariant()}";
                if (known.Add(boardKey))
                {
                    await _repository.AddBoardAsync(JobFetchBoard.Create(userId, board.Provider, board.Token, group.First().Company.Trim(), source), cancellationToken);
                    knownCompanies.Add(group.Key);
                    added++;
                }

                continue;
            }

            if (!knownCompanies.Contains(group.Key))
            {
                toQueue[group.Key] = (group.First().Company.Trim(), group.ToList());
            }
        }

        var now = DateTimeOffset.UtcNow;
        var probes = await _repository.ListProbesAsync(userId, toQueue.Keys.ToArray(), cancellationToken);
        var queued = 0;
        foreach (var (key, (company, seen)) in toQueue)
        {
            if (probes.TryGetValue(key, out var probe)
                && (probe.Pending || probe.Found || (probe.CheckedAt is { } checkedAt && now - checkedAt < RetryMisses)))
            {
                continue;
            }

            if (probe is null)
            {
                probe = JobFetchBoardProbe.Create(userId, key, source, company, now);
                await _repository.AddProbeAsync(probe, cancellationToken);
            }

            var slug = seen.Select(item => item.Slug).FirstOrDefault(item => !string.IsNullOrWhiteSpace(item));
            probe.Queue(
                source,
                Candidates(company, slug),
                seen.Select(item => FetchKeys.TitleKey(item.Title)).Where(title => title.Length > 0).Distinct().Take(MaxTitlesPerCompany),
                now);
            queued++;
        }

        await _repository.SaveChangesAsync(cancellationToken);
        return (added, queued);
    }

    /// <summary>Looks up the oldest queued company of any user. False when the queue is empty.</summary>
    public async Task<bool> ProcessNextAsync(CancellationToken cancellationToken)
    {
        var probe = await _repository.NextPendingProbeAsync(cancellationToken);
        if (probe is null)
        {
            return false;
        }

        var boards = await _repository.ListBoardsAsync(probe.UserId, cancellationToken);
        var known = boards.ToDictionary(board => $"{board.Provider}:{board.Token.ToLowerInvariant()}", StringComparer.Ordinal);
        var titles = probe.Titles.Split('\n', StringSplitOptions.RemoveEmptyEntries).ToHashSet(StringComparer.Ordinal);
        (string Provider, string Token)? found = null;
        foreach (var token in probe.Candidates.Split(',', StringSplitOptions.RemoveEmptyEntries))
        {
            foreach (var gateway in _gateways)
            {
                if (found is not null)
                {
                    break;
                }

                if (known.ContainsKey($"{gateway.Provider}:{token}"))
                {
                    continue; // Already in the directory under another name; nothing to add.
                }

                await Task.Delay(Random.Shared.Next(150, 400), cancellationToken);
                IReadOnlyList<FetchedJob> jobs;
                try
                {
                    jobs = await gateway.ListAsync(token, probe.Company, cancellationToken);
                }
                catch (Exception exception) when (exception is JobBoardException or HttpRequestException
                    || (exception is TaskCanceledException && !cancellationToken.IsCancellationRequested))
                {
                    continue;
                }

                if (jobs.Any(job => SameTitle(FetchKeys.TitleKey(job.Position), titles)))
                {
                    found = (gateway.Provider, token);
                    var board = JobFetchBoard.Create(probe.UserId, gateway.Provider, token, probe.Company, probe.Source);
                    var now = DateTimeOffset.UtcNow;
                    board.RecordRead(now, "ok", jobs.Count);
                    board.SetRemoteRegions(BoardRegions.Summarize(jobs));
                    await _repository.AddBoardAsync(board, cancellationToken);
                }
            }

            if (found is not null)
            {
                break;
            }
        }

        probe.Record(found, DateTimeOffset.UtcNow);
        await _repository.SaveChangesAsync(cancellationToken);
        return true;
    }
}
