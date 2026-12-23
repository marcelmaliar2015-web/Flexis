using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Fills the profile sheet's "Since added" column (see <see cref="ProfileSinceAdded"/>). Rows and Added times come
/// from the sheet; the Applied time is the first tracked status event that counts as applied. Only changed cells
/// are written.
/// </summary>
public sealed class ProfileSinceAddedService
{
    private readonly IJobCatalogRepository _catalog;
    private readonly IJobListingStatusRepository _statuses;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly ILogger<ProfileSinceAddedService> _logger;

    public ProfileSinceAddedService(
        IJobCatalogRepository catalog,
        IJobListingStatusRepository statuses,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        ILogger<ProfileSinceAddedService> logger)
    {
        _catalog = catalog;
        _statuses = statuses;
        _tokens = tokens;
        _sheets = sheets;
        _logger = logger;
    }

    /// <summary>Call right after <see cref="JobStatusTrackingService.TrackAsync"/>, so the status events are fresh.</summary>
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
            .Where(item => JobApplicationTrackerService.IsApplied(item.Status.Trim()))
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .ToDictionary(group => group.Key, group => group.Min(item => item.OccurredAt));
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        foreach (var profile in profiles)
        {
            var spreadsheetId = profile.SpreadsheetId!;
            var tab = JobSheetNames.ProfileMainTab(profile.Title);
            var rows = await _sheets.ReadProfileListingRowsAsync(access.AccessToken, spreadsheetId, tab, cancellationToken);
            var added = await _sheets.ReadAddedTimesAsync(
                access.AccessToken, spreadsheetId, tab, JobWorkbookKind.Profile, cancellationToken);
            var now = DateTimeOffset.UtcNow;
            var values = new Dictionary<int, string>();
            foreach (var row in rows.Where(row => !row.Listing.IsEmpty))
            {
                var applied = JobApplicationTrackerService.IsApplied(row.Listing.Status.Trim());
                DateTimeOffset? appliedTime = applied
                    && appliedAt.TryGetValue((profile.Id, JobFinancialRules.ListingKey(row.Listing)), out var at)
                        ? at
                        : null;
                var text = ProfileSinceAdded.Text(
                    added.TryGetValue(row.RowNumber, out var addedAt) ? addedAt : null,
                    applied,
                    appliedTime,
                    now);
                if (text.Length > 0)
                {
                    values[row.RowNumber] = text;
                }
            }

            var changed = await _sheets.WriteProfileSinceAddedAsync(
                access.AccessToken, spreadsheetId, tab, values, cancellationToken);
            if (changed > 0)
            {
                _logger.LogInformation("Since added: {Changed} cells updated on {Profile}", changed, profile.Title);
            }
        }
    }
}
