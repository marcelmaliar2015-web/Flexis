using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Fills the profile sheet's "Applied after posting" column: how long after the job was posted (the JD's
/// "Posted:" line from jobright) its Status became Applied (the tracked status event). Blank when the row isn't
/// Applied or later, has no posted time, or became Applied before tracking began. Only changed cells are written.
/// </summary>
public sealed class ProfileAppliedTimingService
{
    private readonly IJobCatalogRepository _catalog;
    private readonly JobListingProjectionService _projections;
    private readonly IJobListingStatusRepository _statuses;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly ILogger<ProfileAppliedTimingService> _logger;

    public ProfileAppliedTimingService(
        IJobCatalogRepository catalog,
        JobListingProjectionService projections,
        IJobListingStatusRepository statuses,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        ILogger<ProfileAppliedTimingService> logger)
    {
        _catalog = catalog;
        _projections = projections;
        _statuses = statuses;
        _tokens = tokens;
        _sheets = sheets;
        _logger = logger;
    }

    /// <summary>Call right after <see cref="JobStatusTrackingService.TrackAsync"/>, so rows and events are fresh.</summary>
    public async Task SyncAsync(Guid userId, CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .Where(profile => !string.IsNullOrWhiteSpace(profile.SpreadsheetId))
            .ToArray();
        if (profiles.Length == 0)
        {
            return;
        }

        var events = await _statuses.ListEventsSinceAsync(userId, DateTimeOffset.MinValue, cancellationToken);
        var appliedAt = events
            .Where(item => string.Equals(item.Status, "Applied", StringComparison.OrdinalIgnoreCase))
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .ToDictionary(group => group.Key, group => group.Min(item => item.OccurredAt));
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        foreach (var profile in profiles)
        {
            var rows = await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken);
            var values = new Dictionary<int, string>();
            foreach (var row in rows)
            {
                var listing = JobListingProjectionService.ToListingRow(row);
                if (listing.IsEmpty || !JobApplicationTrackerService.IsApplied(listing.Status.Trim()))
                {
                    continue;
                }

                if (appliedAt.TryGetValue((profile.Id, JobFinancialRules.ListingKey(listing)), out var applied)
                    && JobPosted.FromJd(listing.Jd) is { } posted
                    && applied >= posted)
                {
                    values[row.RowNumber] = JobPosted.Duration(applied - posted);
                }
            }

            var changed = await _sheets.WriteProfileAppliedAfterAsync(
                access.AccessToken,
                profile.SpreadsheetId!,
                JobSheetNames.ProfileMainTab(profile.Title),
                values,
                cancellationToken);
            if (changed > 0)
            {
                _logger.LogInformation("Applied after posting: {Changed} cells updated on {Profile}", changed, profile.Title);
            }
        }
    }
}
