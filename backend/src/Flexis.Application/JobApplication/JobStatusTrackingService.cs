using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Every few minutes: pulls profile workbooks that changed on Drive and records each Status change (with the time
/// Flexis saw it) in <c>job_listing_status_events</c>. That time is what the Applications tab shows as "Marked
/// Applied", so it is accurate to the tick (5 minutes) instead of to the next time someone opened Financial.
/// </summary>
public sealed class JobStatusTrackingService
{
    private readonly JobListingProjectionService _projections;
    private readonly IJobCatalogRepository _catalog;
    private readonly IJobListingStatusRepository _statuses;

    public JobStatusTrackingService(
        JobListingProjectionService projections,
        IJobCatalogRepository catalog,
        IJobListingStatusRepository statuses)
    {
        _projections = projections;
        _catalog = catalog;
        _statuses = statuses;
    }

    public async Task TrackAsync(Guid userId, CancellationToken cancellationToken)
    {
        await _projections.SyncDirtyAsync(userId, cancellationToken);
        var profiles = await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        foreach (var profile in profiles)
        {
            var rows = await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken);
            await RecordAsync(
                userId,
                profile.Id,
                rows.Select(JobListingProjectionService.ToListingRow).ToArray(),
                DateTimeOffset.UtcNow,
                cancellationToken);
        }

        await _statuses.SaveChangesAsync(cancellationToken);
    }

    /// <summary>Compares sheet Status with the last seen Status per listing and records tracked changes.</summary>
    internal async Task RecordAsync(
        Guid userId,
        Guid profileId,
        IReadOnlyList<JobListingRow> listings,
        DateTimeOffset seenAt,
        CancellationToken cancellationToken)
    {
        var states = await _statuses.ListStatesAsync(userId, profileId, cancellationToken);
        var byKey = states.ToDictionary(item => item.ListingKey, StringComparer.Ordinal);
        foreach (var listing in listings)
        {
            if (listing.IsEmpty)
            {
                continue;
            }

            var key = JobFinancialRules.ListingKey(listing);
            var status = listing.Status.Trim();
            if (!byKey.TryGetValue(key, out var state))
            {
                var created = JobListingStatusState.Create(userId, profileId, key, status);
                await _statuses.AddStateAsync(created, cancellationToken);
                byKey[key] = created;
                continue;
            }

            if (string.Equals(state.Status, status, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            state.SetStatus(status);
            if (JobFinancialRules.IsTrackedStatus(status))
            {
                await _statuses.AddEventAsync(
                    JobListingStatusEvent.Create(userId, profileId, key, status, seenAt),
                    cancellationToken);
            }
        }
    }
}
