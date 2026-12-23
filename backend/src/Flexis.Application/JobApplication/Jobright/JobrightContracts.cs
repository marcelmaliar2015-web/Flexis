using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Jobright;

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

    Task AddAsync(JobrightConnection connection, CancellationToken cancellationToken);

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
