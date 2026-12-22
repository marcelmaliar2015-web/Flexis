using System.Text.Json;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Jobright;

public sealed record JobrightFetchRunDto(
    DateTimeOffset StartedAt,
    DateTimeOffset FinishedAt,
    string Trigger,
    string Status,
    int Read,
    int Added,
    int AlreadyThere,
    int Filtered,
    IReadOnlyDictionary<string, int> Reasons,
    string Message);

/// <summary>A jobright listing on a profile main tab (a row whose JD has jobright's "Posted:" line).</summary>
public sealed record JobrightListingStatDto(
    Guid ProfileId,
    string ProfileTitle,
    DateTimeOffset PostedAt,
    string Status,
    bool Applied,
    DateTimeOffset? AppliedAt);

public sealed record JobrightStatisticsDto(
    IReadOnlyList<JobrightFetchRunDto> Runs,
    IReadOnlyList<JobrightListingStatDto> Listings);

/// <summary>Statistics → jobright: fetch-run history plus how the jobright listings on profile sheets did.</summary>
public sealed class JobrightStatisticsService
{
    private static readonly TimeSpan History = TimeSpan.FromDays(366);

    private readonly IJobrightConnectionRepository _connections;
    private readonly IJobCatalogRepository _catalog;
    private readonly JobListingProjectionService _projections;
    private readonly IJobListingStatusRepository _statuses;

    public JobrightStatisticsService(
        IJobrightConnectionRepository connections,
        IJobCatalogRepository catalog,
        JobListingProjectionService projections,
        IJobListingStatusRepository statuses)
    {
        _connections = connections;
        _catalog = catalog;
        _projections = projections;
        _statuses = statuses;
    }

    public async Task<JobrightStatisticsDto> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        var runs = (await _connections.ListFetchRunsAsync(userId, DateTimeOffset.UtcNow - History, cancellationToken))
            .Select(run => new JobrightFetchRunDto(
                run.StartedAt,
                run.FinishedAt,
                run.Trigger,
                run.Status,
                run.Read,
                run.Added,
                run.AlreadyThere,
                run.Filtered,
                ParseReasons(run.ReasonsJson),
                run.Message))
            .ToArray();

        var events = await _statuses.ListEventsSinceAsync(userId, DateTimeOffset.MinValue, cancellationToken);
        var appliedAt = events
            .Where(item => string.Equals(item.Status, "Applied", StringComparison.OrdinalIgnoreCase))
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .ToDictionary(group => group.Key, group => group.Min(item => item.OccurredAt));
        var profiles = await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        var listings = new List<JobrightListingStatDto>();
        foreach (var profile in profiles)
        {
            var rows = await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken);
            foreach (var row in rows)
            {
                var listing = JobListingProjectionService.ToListingRow(row);
                if (listing.IsEmpty || JobPosted.FromJd(listing.Jd) is not { } posted)
                {
                    continue;
                }

                var status = listing.Status.Trim();
                var applied = JobApplicationTrackerService.IsApplied(status);
                DateTimeOffset? at = applied
                    && appliedAt.TryGetValue((profile.Id, JobFinancialRules.ListingKey(listing)), out var value)
                    ? value
                    : null;
                listings.Add(new JobrightListingStatDto(profile.Id, profile.Title, posted, status, applied, at));
            }
        }

        return new JobrightStatisticsDto(runs, listings);
    }

    private static IReadOnlyDictionary<string, int> ParseReasons(string json)
    {
        try
        {
            return JsonSerializer.Deserialize<Dictionary<string, int>>(json) ?? [];
        }
        catch (JsonException)
        {
            return new Dictionary<string, int>();
        }
    }
}
