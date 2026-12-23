using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch;

public sealed record FetchStatFeedDto(Guid Id, string Name, string PresetName, bool ReadsBoards);

/// <summary>
/// One company board for one feed. Activity: "active" (a fitting job posted within the preset's window seen in the
/// last 7 days, or a job added in the last 7 days), "open" (fitting jobs open, nothing new lately), "quiet" (fitted
/// before, nothing fits now), "never" (read, never had a fitting job), "unread" (this feed has not read it yet).
/// </summary>
public sealed record FetchBoardActivityDto(
    Guid FeedId,
    Guid BoardId,
    string Company,
    string Provider,
    string Token,
    string Url,
    string Origin,
    bool Enabled,
    IReadOnlyList<string> RemoteRegions,
    DateTimeOffset? FirstReadAt,
    DateTimeOffset? LastReadAt,
    int Reads,
    int Open,
    int Matching,
    int Fresh,
    DateTimeOffset? LastMatchedAt,
    DateTimeOffset? LastFreshAt,
    int Added30,
    int AddedTotal,
    DateTimeOffset? LastAddedAt,
    string Activity);

/// <summary>Jobs a feed added per engine and company (all engines, from the added-jobs record).</summary>
public sealed record FetchCompanyAddedDto(
    Guid FeedId,
    string Engine,
    string Company,
    string BoardProvider,
    int Added,
    int Added30,
    DateTimeOffset LastAddedAt);

public sealed record FetchLookupItemDto(string Company, bool Pending, bool Found, string Provider, string Token, DateTimeOffset QueuedAt, DateTimeOffset? CheckedAt);

/// <summary>Company directory growth from one engine's jobs (direct links and lookups).</summary>
public sealed record FetchLookupStatsDto(
    string Source,
    int Queued,
    int Checked,
    int Found,
    int BoardsInDirectory,
    int BoardsEnabled,
    int OpenJobs,
    int JobsAdded,
    IReadOnlyList<FetchLookupItemDto> Recent);

public sealed record FetchCompanyStatisticsDto(
    IReadOnlyList<FetchStatFeedDto> Feeds,
    IReadOnlyList<FetchBoardActivityDto> Boards,
    IReadOnlyList<FetchCompanyAddedDto> Companies,
    IReadOnlyList<FetchLookupStatsDto> Lookups);

/// <summary>Statistics → Job fetch → Companies: which companies give each feed jobs, and how the directory grows.</summary>
public sealed class FetchCompanyStatisticsService
{
    public static readonly TimeSpan ActiveWindow = TimeSpan.FromDays(7);
    private static readonly TimeSpan History = TimeSpan.FromDays(366);

    private readonly IJobFetchRepository _repository;
    private readonly IReadOnlyDictionary<string, IJobBoardGateway> _gateways;

    public FetchCompanyStatisticsService(IJobFetchRepository repository, IEnumerable<IJobBoardGateway> gateways)
    {
        _repository = repository;
        _gateways = gateways.ToDictionary(gateway => gateway.Provider, StringComparer.Ordinal);
    }

    public static string Activity(JobFetchBoardFeedStat? stat, DateTimeOffset? lastAddedAt, DateTimeOffset now)
    {
        if (stat is null)
        {
            return lastAddedAt is { } added && now - added < ActiveWindow ? "active" : "unread";
        }

        if ((stat.LastFreshAt is { } fresh && now - fresh < ActiveWindow) || (lastAddedAt is { } at && now - at < ActiveWindow))
        {
            return "active";
        }

        if (stat.LastMatching > 0)
        {
            return "open";
        }

        return stat.LastMatchedAt is null ? "never" : "quiet";
    }

    public async Task<FetchCompanyStatisticsDto> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var feeds = await _repository.ListFeedsAsync(userId, cancellationToken);
        var presets = (await _repository.ListPresetsAsync(userId, cancellationToken)).ToDictionary(preset => preset.Id);
        var boards = await _repository.ListBoardsAsync(userId, cancellationToken);
        var stats = (await _repository.ListAllBoardFeedStatsAsync(userId, cancellationToken))
            .ToDictionary(stat => (stat.FeedId, stat.BoardId));
        var added = await _repository.ListAddedJobsAsync(userId, now - History, cancellationToken);
        var probes = await _repository.ListAllProbesAsync(userId, cancellationToken);

        var feedDtos = feeds
            .OrderBy(feed => feed.Name, StringComparer.OrdinalIgnoreCase)
            .Select(feed => new FetchStatFeedDto(
                feed.Id,
                feed.Name,
                presets.TryGetValue(feed.PresetId, out var preset) ? preset.Name : string.Empty,
                FeedEngineSettings.ListFromJson(feed.EnginesJson).Any(engine => engine.Enabled && JobFetchBoard.Providers.Contains(engine.Engine))))
            .ToArray();

        // Added jobs per feed and board (any engine whose link was on the board).
        var addedByBoard = added
            .Where(job => job.BoardProvider.Length > 0)
            .GroupBy(job => (job.FeedId, job.BoardProvider, job.BoardToken))
            .ToDictionary(group => group.Key, group => (Total: group.Count(), Recent: group.Count(job => now - job.AddedAt < TimeSpan.FromDays(30)), Last: group.Max(job => job.AddedAt)));

        var boardDtos = new List<FetchBoardActivityDto>();
        foreach (var feed in feeds)
        {
            foreach (var board in boards)
            {
                stats.TryGetValue((feed.Id, board.Id), out var stat);
                var hasAdded = addedByBoard.TryGetValue((feed.Id, board.Provider, board.Token.ToLowerInvariant()), out var adds);
                boardDtos.Add(new FetchBoardActivityDto(
                    feed.Id,
                    board.Id,
                    board.CompanyName.Length > 0 ? board.CompanyName : board.Token,
                    board.Provider,
                    board.Token,
                    _gateways.TryGetValue(board.Provider, out var gateway) ? gateway.BoardUrl(board.Token) : string.Empty,
                    board.Origin,
                    board.Enabled,
                    BoardRegions.Parse(board.RemoteRegions),
                    stat?.FirstReadAt,
                    stat?.LastReadAt,
                    stat?.Reads ?? 0,
                    stat?.LastOpen ?? board.LastJobCount,
                    stat?.LastMatching ?? 0,
                    stat?.LastFresh ?? 0,
                    stat?.LastMatchedAt,
                    stat?.LastFreshAt,
                    hasAdded ? adds.Recent : 0,
                    hasAdded ? adds.Total : 0,
                    hasAdded ? adds.Last : null,
                    Activity(stat, hasAdded ? adds.Last : null, now)));
            }
        }

        var companies = added
            .GroupBy(job => (job.FeedId, job.Engine, job.CompanyKey))
            .Select(group => new FetchCompanyAddedDto(
                group.Key.FeedId,
                group.Key.Engine,
                group.OrderByDescending(job => job.AddedAt).First().Company,
                group.Select(job => job.BoardProvider).FirstOrDefault(provider => provider.Length > 0) ?? string.Empty,
                group.Count(),
                group.Count(job => now - job.AddedAt < TimeSpan.FromDays(30)),
                group.Max(job => job.AddedAt)))
            .OrderByDescending(item => item.Added)
            .ToArray();

        var lookups = new[] { FetchEngines.Himalayas, FetchEngines.Jobright }
            .Select(source =>
            {
                var mine = probes.Where(probe => probe.Source == source).ToArray();
                var fromSource = boards.Where(board => board.Origin == source).ToArray();
                var tokens = fromSource.Select(board => (board.Provider, board.Token.ToLowerInvariant())).ToHashSet();
                return new FetchLookupStatsDto(
                    source,
                    mine.Count(probe => probe.Pending),
                    mine.Count(probe => !probe.Pending),
                    mine.Count(probe => probe.Found),
                    fromSource.Length,
                    fromSource.Count(board => board.Enabled),
                    fromSource.Sum(board => board.LastJobCount),
                    added.Count(job => job.BoardProvider.Length > 0 && tokens.Contains((job.BoardProvider, job.BoardToken))),
                    mine
                        .OrderByDescending(probe => probe.CheckedAt ?? probe.QueuedAt)
                        .Take(100)
                        .Select(probe => new FetchLookupItemDto(probe.Company, probe.Pending, probe.Found, probe.BoardProvider, probe.BoardToken, probe.QueuedAt, probe.CheckedAt))
                        .ToArray());
            })
            .ToArray();

        return new FetchCompanyStatisticsDto(feedDtos, boardDtos, companies, lookups);
    }
}
