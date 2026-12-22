using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Jobright;

public sealed record JobrightStatusDto(
    bool HasSession,
    string SessionState,
    DateTimeOffset? SessionCheckedAt,
    string FilterName,
    Guid? SourceId,
    int? LocationSheetId,
    string LocationName,
    int MaxNewJobs,
    int MaxNewJobsLimit,
    int IntervalHours,
    IReadOnlyList<int> IntervalOptions,
    DateTimeOffset? NextRunAt,
    JobrightLastRunDto? LastRun,
    JobrightRunProgressDto? Running,
    JobrightFilterSettings Filters,
    JobrightFilterSettings DefaultFilters,
    IReadOnlyList<int> PostedWithinOptions,
    int HistoryCount = 0,
    int CarryOverJobs = 0,
    int NextRunTarget = 0);

public sealed record JobrightLastRunDto(
    DateTimeOffset At,
    string Status,
    string Message,
    int Read,
    int Added,
    int Skipped);

public sealed record JobrightRunProgressDto(
    DateTimeOffset QueuedAt,
    string Trigger,
    string Message,
    int Read,
    int Added,
    int Skipped,
    int Filtered,
    int Checked = 0);

public sealed record JobrightSessionRequest(string? Session);

public sealed record JobrightSettingsRequest(
    Guid? SourceId,
    int? LocationSheetId,
    int MaxNewJobs,
    int IntervalHours,
    JobrightFilterSettings? Filters = null);

/// <summary>One job from the jobright Recommended feed, already shaped for a source row.</summary>
public sealed record JobrightJob(string JobId, string Company, string Position, string Link, string Jd, JobrightJobFacts Facts);

/// <summary>jobright fields the Flexis-side filters look at.</summary>
public sealed record JobrightJobFacts(
    bool IsRemote,
    DateTimeOffset? PublishedAt,
    IReadOnlyList<string> Tags,
    bool ClearanceRequired,
    bool CitizenOnly,
    bool WorkAuthRequired)
{
    public static readonly JobrightJobFacts Empty = new(false, null, [], false, false, false);
}

public sealed record JobrightFeedPage(IReadOnlyList<JobrightJob> Jobs, int RawCount);

/// <summary>Talks to jobright.ai with the user's browser session cookie.</summary>
public interface IJobrightGateway
{
    /// <summary>One page of the Recommended feed (it follows the filter active on jobright).</summary>
    Task<JobrightFeedPage> ListRecommendedAsync(
        string session,
        int position,
        int count,
        bool refresh,
        bool newestFirst,
        CancellationToken cancellationToken);

    /// <summary>Checks the session and returns the active jobright filter name ("" when none).</summary>
    Task<string> GetActiveFilterNameAsync(string session, CancellationToken cancellationToken);

    /// <summary>
    /// The active jobright filter's name and a fingerprint of its settings, so a run can tell the filter changed.
    /// Fingerprint is "" when there is no active filter.
    /// </summary>
    Task<(string Name, string Fingerprint)> GetActiveFilterAsync(string session, CancellationToken cancellationToken);
}

public interface IJobrightConnectionRepository
{
    Task<JobrightConnection?> GetAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobrightConnection>> ListScheduledAsync(CancellationToken cancellationToken);

    Task AddAsync(JobrightConnection connection, CancellationToken cancellationToken);

    /// <summary>Fetch history: ids of jobright jobs earlier runs already checked.</summary>
    Task<HashSet<string>> ListSeenJobIdsAsync(Guid userId, CancellationToken cancellationToken);

    Task<int> CountSeenJobsAsync(Guid userId, CancellationToken cancellationToken);

    /// <summary>Adds ids that are not in the history yet (callers pass only new ids) and saves.</summary>
    Task AddSeenJobsAsync(Guid userId, IReadOnlyCollection<string> jobIds, DateTimeOffset seenAt, CancellationToken cancellationToken);

    /// <summary>Deletes history entries older than <paramref name="before"/>, or all of them when null.</summary>
    Task<int> DeleteSeenJobsAsync(Guid userId, DateTimeOffset? before, CancellationToken cancellationToken);

    /// <summary>Stores one finished fetch run (saved immediately).</summary>
    Task AddFetchRunAsync(JobrightFetchRun run, CancellationToken cancellationToken);

    /// <summary>Fetch runs that finished at or after <paramref name="since"/>, oldest first.</summary>
    Task<IReadOnlyList<JobrightFetchRun>> ListFetchRunsAsync(Guid userId, DateTimeOffset since, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

/// <summary>jobright rejected the session (logged out, expired, or cookie missing).</summary>
public sealed class JobrightSessionExpiredException(string message) : Exception(message);

/// <summary>jobright answered with something Flexis could not use.</summary>
public sealed class JobrightRequestException(string message, bool limited = false) : Exception(message)
{
    /// <summary>jobright refused because of too many requests (not a logout).</summary>
    public bool Limited { get; } = limited;
}
