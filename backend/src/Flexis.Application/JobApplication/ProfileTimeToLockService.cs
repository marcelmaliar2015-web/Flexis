using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Fills the profile sheet's "Time to lock" column: how long each row's Status stays editable (24 hours after
/// Added, or until a temporary Status unlock covering it ends), then "Locked". Reads the rows, the Added times and
/// the active unlocks from the same sources as the sheet lock. Only changed cells are written.
/// </summary>
public sealed class ProfileTimeToLockService
{
    private readonly IJobCatalogRepository _catalog;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly IStatusUnlockSource _unlocks;
    private readonly ILogger<ProfileTimeToLockService> _logger;

    public ProfileTimeToLockService(
        IJobCatalogRepository catalog,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        IStatusUnlockSource unlocks,
        ILogger<ProfileTimeToLockService> logger)
    {
        _catalog = catalog;
        _tokens = tokens;
        _sheets = sheets;
        _unlocks = unlocks;
        _logger = logger;
    }

    public async Task SyncAsync(Guid userId, CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .Where(profile => !string.IsNullOrWhiteSpace(profile.SpreadsheetId))
            .ToArray();
        if (profiles.Length == 0)
        {
            return;
        }

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        foreach (var profile in profiles)
        {
            var spreadsheetId = profile.SpreadsheetId!;
            var tab = JobSheetNames.ProfileMainTab(profile.Title);
            var rows = await _sheets.ReadProfileListingRowsAsync(access.AccessToken, spreadsheetId, tab, cancellationToken);
            var added = await _sheets.ReadAddedTimesAsync(
                access.AccessToken, spreadsheetId, tab, JobWorkbookKind.Profile, cancellationToken);
            var unlocks = await _unlocks.ActiveForSpreadsheetAsync(spreadsheetId, cancellationToken);
            var now = DateTimeOffset.UtcNow;
            var values = new Dictionary<int, string>();
            foreach (var row in rows.Where(row => !row.Listing.IsEmpty))
            {
                var locksAt = ProfileStatusLockRules.LocksAt(
                    added.TryGetValue(row.RowNumber, out var at) ? at : null,
                    row.Listing,
                    unlocks,
                    now);
                values[row.RowNumber] = ProfileStatusLockRules.TimeToLock(locksAt, now);
            }

            var changed = await _sheets.WriteProfileTimeToLockAsync(
                access.AccessToken, spreadsheetId, tab, values, cancellationToken);
            if (changed > 0)
            {
                _logger.LogInformation("Time to lock: {Changed} cells updated on {Profile}", changed, profile.Title);
            }
        }
    }
}
