using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Keeps the 24-hour Status lock current. A row's Status must lock once its Added time is a day old even when
/// no pipeline update runs, so a background tick re-applies each profile's lock. Unchanged tabs are skipped.
/// </summary>
public sealed class ProfileStatusLockService
{
    private readonly IJobCatalogRepository _items;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly JobPipelineLocks _locks;
    private readonly ILogger<ProfileStatusLockService> _logger;

    public ProfileStatusLockService(
        IJobCatalogRepository items,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        JobPipelineLocks locks,
        ILogger<ProfileStatusLockService> logger)
    {
        _items = items;
        _tokens = tokens;
        _sheets = sheets;
        _locks = locks;
        _logger = logger;
    }

    public async Task RefreshAllAsync(CancellationToken cancellationToken)
    {
        var profiles = await _items.ListAllAsync(JobCatalogKind.Profile, cancellationToken);
        foreach (var group in profiles.GroupBy(item => item.UserId))
        {
            GoogleSheetAccess access;
            try
            {
                access = await _tokens.GetSheetAccessAsync(group.Key, cancellationToken);
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // Google not connected (or access revoked): nothing to refresh for this user.
                continue;
            }

            foreach (var profile in group)
            {
                try
                {
                    using var gate = await _locks.AcquireAsync(group.Key, cancellationToken);
                    await _sheets.ProtectWorkbookAsync(
                        access.AccessToken,
                        profile.SpreadsheetId,
                        access.OwnerEmail,
                        JobWorkbookKind.Profile,
                        cancellationToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogWarning(
                        "Could not refresh the Status lock on profile {ProfileId}: {Message}",
                        profile.Id,
                        exception.Message);
                }
            }
        }
    }
}
