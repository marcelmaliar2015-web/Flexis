using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>One engine in a feed's ordered list.</summary>
/// <param name="MaxNewJobs">At most this many new jobs from this engine per run; null = up to the feed's amount.</param>
/// <param name="Keywords">Himalayas: search terms (empty = the whole newest-first feed).</param>
/// <param name="CompanyLookup">Himalayas and jobright: grow the company directory from this engine's jobs:
/// "off", "matching" (jobs that fit the preset, any age) or "all" (every fetched job). Null = off
/// (Himalayas: "matching" when the feed's older lookup setting was on).</param>
public sealed record FeedEngineSettings(
    string Engine,
    bool Enabled,
    int? MaxNewJobs = null,
    IReadOnlyList<string>? Keywords = null,
    string? CompanyLookup = null)
{
    public const string LookupOff = "off";
    public const string LookupMatching = "matching";
    public const string LookupAll = "all";

    public static bool SupportsLookup(string engine) => engine is FetchEngines.Himalayas or FetchEngines.Jobright;

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    [System.Text.Json.Serialization.JsonIgnore]
    public IReadOnlyList<string> KeywordList => Keywords ?? [];

    public static IReadOnlyList<FeedEngineSettings> ListFromJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return [];
        }

        try
        {
            return JsonSerializer.Deserialize<List<FeedEngineSettings>>(json, Json) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    public static string ListToJson(IEnumerable<FeedEngineSettings> engines) => JsonSerializer.Serialize(engines, Json);

    /// <summary>Validates and completes an engine list: known engines, each once, every engine present (off if missing).</summary>
    public static IReadOnlyList<FeedEngineSettings> Normalize(IEnumerable<FeedEngineSettings>? engines)
    {
        var result = new List<FeedEngineSettings>();
        foreach (var engine in engines ?? [])
        {
            var key = (engine.Engine ?? string.Empty).Trim().ToLowerInvariant();
            if (!FetchEngines.Keys.Contains(key))
            {
                throw new ValidationFailedException($"Unknown fetch engine \"{engine.Engine}\".");
            }

            if (result.Any(item => item.Engine == key))
            {
                throw new ValidationFailedException($"{FetchEngines.Name(key)} is listed twice.");
            }

            if (engine.MaxNewJobs is { } max && (max < JobFetchFeed.MinNewJobs || max > JobFetchFeed.MaxNewJobsLimit))
            {
                throw new ValidationFailedException(
                    $"{FetchEngines.Name(key)}: limit must be between {JobFetchFeed.MinNewJobs} and {JobFetchFeed.MaxNewJobsLimit}.");
            }

            var keywords = (engine.Keywords ?? [])
                .Select(word => (word ?? string.Empty).Trim())
                .Where(word => word.Length > 0)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();
            if (keywords.Length > 20 || keywords.Any(word => word.Length > 80))
            {
                throw new ValidationFailedException($"{FetchEngines.Name(key)}: up to 20 search terms, 80 characters each.");
            }

            var lookup = (engine.CompanyLookup ?? string.Empty).Trim().ToLowerInvariant();
            if (lookup.Length > 0 && lookup is not (LookupOff or LookupMatching or LookupAll))
            {
                throw new ValidationFailedException($"{FetchEngines.Name(key)}: choose how to add companies from the list.");
            }

            result.Add(new FeedEngineSettings(
                key,
                engine.Enabled,
                engine.MaxNewJobs,
                key == FetchEngines.Himalayas ? keywords : [],
                SupportsLookup(key) && lookup.Length > 0 ? lookup : null));
        }

        foreach (var key in FetchEngines.Keys.Where(key => result.All(item => item.Engine != key)))
        {
            result.Add(new FeedEngineSettings(key, false));
        }

        return result;
    }
}

/// <summary>The engine catalog.</summary>
public static class FetchEngines
{
    public const string Jobright = "jobright";
    public const string Himalayas = "himalayas";
    public const string Greenhouse = JobFetchBoard.Greenhouse;
    public const string Lever = JobFetchBoard.Lever;
    public const string Ashby = JobFetchBoard.Ashby;

    public static readonly string[] Keys = [Jobright, Himalayas, Greenhouse, Lever, Ashby];

    public static string Name(string key) => key switch
    {
        Jobright => "jobright.ai",
        Himalayas => "Himalayas",
        Greenhouse => "Greenhouse",
        Lever => "Lever",
        Ashby => "Ashby",
        _ => key
    };

    public static string Description(string key) => key switch
    {
        Jobright => "Your jobright.ai Recommended feed (needs your jobright session). Location follows your jobright filter.",
        Himalayas => "Remote-only job board with a public API. Reads newest first; optional search terms.",
        Greenhouse => "Company career boards hosted on Greenhouse. Reads every enabled Greenhouse board in the company directory.",
        Lever => "Company career boards hosted on Lever. Reads every enabled Lever board in the company directory.",
        Ashby => "Company career boards hosted on Ashby. Reads every enabled Ashby board in the company directory.",
        _ => string.Empty
    };

    public static bool UsesBoards(string key) => key is Greenhouse or Lever or Ashby;
}

// ---- DTOs ----

public sealed record FetchOverviewDto(
    IReadOnlyList<FetchFeedDto> Feeds,
    IReadOnlyList<FetchPresetDto> Presets,
    IReadOnlyList<FetchEngineDto> Engines,
    JobrightAccountDto Jobright,
    FetchOptionsDto Options);

public sealed record FetchFeedDto(
    Guid Id,
    string Name,
    bool Enabled,
    Guid? SourceId,
    int? LocationSheetId,
    string LocationName,
    Guid PresetId,
    string PresetName,
    IReadOnlyList<FeedEngineSettings> Engines,
    int MaxNewJobs,
    bool CatchUpShortfall,
    int CarryOverJobs,
    int NextRunTarget,
    int IntervalHours,
    DateTimeOffset? NextRunAt,
    FetchLastRunDto? LastRun,
    FetchRunProgressDto? Running,
    int HistoryCount,
    bool LearnCompanies,
    int CompanyLookups);

public sealed record FetchLastRunDto(DateTimeOffset At, string Status, string Message, int Read, int Added, int Skipped);

public sealed record FetchEngineProgressDto(
    string Engine,
    string Status,
    string Note,
    int Read,
    int Added,
    int Skipped,
    int Filtered,
    int Checked);

public sealed record FetchRunProgressDto(
    DateTimeOffset QueuedAt,
    bool Stopping,
    string Trigger,
    string Message,
    int Target,
    int Read,
    int Added,
    int Skipped,
    int Filtered,
    int Checked,
    string? CurrentEngine,
    IReadOnlyList<FetchEngineProgressDto> Engines);

public sealed record FetchPresetDto(
    Guid Id,
    string Name,
    string Description,
    FetchPresetFilters Filters,
    IReadOnlyList<string> UsedBy,
    DateTimeOffset UpdatedAt);

/// <summary>Readiness of an engine for this user (jobright session, boards in the directory).</summary>
public sealed record FetchEngineDto(string Key, string Name, string Description, bool Ready, string Status, int Boards, int EnabledBoards);

public sealed record JobrightAccountDto(bool HasSession, string SessionState, DateTimeOffset? SessionCheckedAt, string FilterName);

public sealed record FetchOptionsDto(
    IReadOnlyList<int> IntervalOptions,
    IReadOnlyList<int> PostedWithinOptions,
    int MaxNewJobsLimit,
    IReadOnlyList<FetchLocationOption> Locations,
    FetchPresetFilters DefaultFilters);

public sealed record FetchBoardDto(
    Guid Id,
    string Provider,
    string Token,
    string CompanyName,
    string Origin,
    bool Enabled,
    DateTimeOffset? LastCheckedAt,
    string LastStatus,
    int LastJobCount,
    string Url,
    /// <summary>Where its remote jobs could be done from at the last read (ISO codes, "WW", "?").</summary>
    IReadOnlyList<string> RemoteRegions);

public sealed record FetchBoardDiscoveryDto(int Found, int Added, IReadOnlyList<FetchBoardDto> Boards);

public sealed record FetchRunEngineDto(string Engine, string Status, string Note, int Read, int Added, int Skipped, int Filtered, int Checked);

public sealed record FetchSampleDto(string Engine, string Company, string Position, string Link, string Location, DateTimeOffset? PostedAt);

public sealed record FetchRunDto(
    Guid Id,
    Guid? FeedId,
    string FeedName,
    DateTimeOffset StartedAt,
    DateTimeOffset FinishedAt,
    string Trigger,
    string Status,
    int Read,
    int Added,
    int AlreadyThere,
    int Filtered,
    IReadOnlyDictionary<string, int> Reasons,
    IReadOnlyList<FetchRunEngineDto> Engines,
    IReadOnlyList<FetchSampleDto> Samples,
    string Message);

// ---- Requests ----

public sealed record FetchPresetRequest(string? Name, string? Description, FetchPresetFilters? Filters);

public sealed record FetchFeedRequest(
    string? Name,
    bool Enabled,
    Guid? SourceId,
    int? LocationSheetId,
    Guid? PresetId,
    IReadOnlyList<FeedEngineSettings>? Engines,
    int MaxNewJobs,
    bool CatchUpShortfall,
    int IntervalHours,
    /// <summary>Null = keep the current setting.</summary>
    bool? LearnCompanies = null,
    /// <summary>0 to 30; null = keep the current setting.</summary>
    int? CompanyLookups = null);

public sealed record JobrightSessionRequest(string? Session);

public sealed record FetchBoardAddRequest(string? Url, string? CompanyName);

public sealed record FetchBoardUpdateRequest(bool Enabled);

/// <summary>Several boards at once. Action: "enable", "disable" or "delete".</summary>
public sealed record FetchBoardBulkRequest(IReadOnlyList<Guid> BoardIds, string Action);

public sealed record FetchBoardBulkResult(int Changed, IReadOnlyList<FetchBoardDto> Boards);

// ---- Persistence ----

public interface IJobFetchRepository
{
    Task<IReadOnlyList<JobFetchPreset>> ListPresetsAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobFetchPreset?> GetPresetAsync(Guid userId, Guid presetId, CancellationToken cancellationToken);

    Task AddPresetAsync(JobFetchPreset preset, CancellationToken cancellationToken);

    void RemovePreset(JobFetchPreset preset);

    Task<IReadOnlyList<JobFetchFeed>> ListFeedsAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobFetchFeed?> GetFeedAsync(Guid userId, Guid feedId, CancellationToken cancellationToken);

    /// <summary>Enabled, scheduled feeds of every user (no tracking).</summary>
    Task<IReadOnlyList<JobFetchFeed>> ListScheduledFeedsAsync(CancellationToken cancellationToken);

    Task AddFeedAsync(JobFetchFeed feed, CancellationToken cancellationToken);

    void RemoveFeed(JobFetchFeed feed);

    Task<IReadOnlyList<JobFetchBoard>> ListBoardsAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobFetchBoard?> GetBoardAsync(Guid userId, Guid boardId, CancellationToken cancellationToken);

    Task AddBoardAsync(JobFetchBoard board, CancellationToken cancellationToken);

    void RemoveBoard(JobFetchBoard board);

    /// <summary>Earlier lookups of these company slugs (tracked, so they can be updated).</summary>
    Task<Dictionary<string, JobFetchBoardProbe>> ListProbesAsync(Guid userId, IReadOnlyCollection<string> keys, CancellationToken cancellationToken);

    Task AddProbeAsync(JobFetchBoardProbe probe, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobFetchBoardProbe>> ListAllProbesAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>The oldest queued lookup of any user (tracked), or null.</summary>
    Task<JobFetchBoardProbe?> NextPendingProbeAsync(CancellationToken cancellationToken);

    /// <summary>A feed's board statistics (tracked, so a run can update them).</summary>
    Task<Dictionary<Guid, JobFetchBoardFeedStat>> ListBoardFeedStatsAsync(Guid feedId, CancellationToken cancellationToken);

    Task AddBoardFeedStatAsync(JobFetchBoardFeedStat stat, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobFetchBoardFeedStat>> ListAllBoardFeedStatsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Records jobs a run added and saves.</summary>
    Task AddAddedJobsAsync(IReadOnlyCollection<JobFetchAddedJob> jobs, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobFetchAddedJob>> ListAddedJobsAsync(Guid userId, DateTimeOffset since, CancellationToken cancellationToken);

    /// <summary>Distinct (link, company) pairs from every listing the user has in Flexis, for board discovery.</summary>
    Task<IReadOnlyList<(string Link, string Company)>> ListKnownLinksAsync(Guid userId, CancellationToken cancellationToken);

    Task<HashSet<string>> ListHistoryKeysAsync(Guid feedId, CancellationToken cancellationToken);

    Task<int> CountHistoryAsync(Guid feedId, CancellationToken cancellationToken);

    Task<Dictionary<Guid, int>> CountHistoryByFeedAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Adds keys that are not in the history yet and saves.</summary>
    Task AddHistoryAsync(Guid userId, Guid feedId, IReadOnlyCollection<string> keys, DateTimeOffset seenAt, CancellationToken cancellationToken);

    /// <summary>Deletes a feed's history entries older than <paramref name="before"/>, or all when null.</summary>
    Task<int> DeleteHistoryAsync(Guid feedId, DateTimeOffset? before, CancellationToken cancellationToken);

    Task AddRunAsync(JobFetchRun run, CancellationToken cancellationToken);

    /// <summary>Runs (previews included) that finished at or after <paramref name="since"/>, newest first.</summary>
    Task<IReadOnlyList<JobFetchRun>> ListRunsAsync(Guid userId, Guid? feedId, DateTimeOffset since, int limit, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

// ---- Provider gateways (Infrastructure) ----

/// <summary>A provider refused or failed; <see cref="NotFound"/> = the board does not exist.</summary>
public sealed class JobBoardException(string message, bool notFound = false, bool limited = false) : Exception(message)
{
    public bool NotFound { get; } = notFound;

    public bool Limited { get; } = limited;
}

public sealed record HimalayasPage(IReadOnlyList<FetchedJob> Jobs, int RawCount, string? NextCursor);

public interface IHimalayasGateway
{
    /// <summary>Newest-first feed of all remote jobs (cursor paging; null cursor = first page).</summary>
    Task<HimalayasPage> BrowseAsync(string? cursor, CancellationToken cancellationToken);

    /// <summary>Search, newest first (page starts at 1).</summary>
    Task<HimalayasPage> SearchAsync(string query, int page, CancellationToken cancellationToken);
}

/// <summary>Reads one company board. Jobs may come without a description (see <see cref="NeedsDetail"/>).</summary>
public interface IJobBoardGateway
{
    string Provider { get; }

    /// <summary>True when <see cref="ListAsync"/> returns jobs without the description; call <see cref="CompleteAsync"/>.</summary>
    bool NeedsDetail { get; }

    Task<IReadOnlyList<FetchedJob>> ListAsync(string token, string companyName, CancellationToken cancellationToken);

    /// <summary>Fills in the description (and facts read from it) for a job from <see cref="ListAsync"/>.</summary>
    Task<FetchedJob> CompleteAsync(string token, FetchedJob job, CancellationToken cancellationToken);

    /// <summary>Public URL of the board, for display.</summary>
    string BoardUrl(string token);
}
