using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Gives every profile job that has both a link and a resume (Download) a permanent ID (FX-00123), keeps the stored
/// details current, and writes the ID into the profile sheet's "ID" column. New IDs follow resume creation time.
/// </summary>
public sealed class JobListingIdentityService
{
    // One assignment at a time in this process, so two callers never hand out the same number.
    private static readonly SemaphoreSlim AssignLock = new(1, 1);

    private readonly IJobListingIdentityRepository _identities;
    private readonly JobListingProjectionService _projections;
    private readonly IJobResumeRepository _resumes;
    private readonly IJobCatalogRepository _catalog;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly ILogger<JobListingIdentityService> _logger;

    public JobListingIdentityService(
        IJobListingIdentityRepository identities,
        JobListingProjectionService projections,
        IJobResumeRepository resumes,
        IJobCatalogRepository catalog,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        ILogger<JobListingIdentityService> logger)
    {
        _identities = identities;
        _projections = projections;
        _resumes = resumes;
        _catalog = catalog;
        _tokens = tokens;
        _sheets = sheets;
        _logger = logger;
    }

    /// <summary>Assigns missing IDs from the indexed profile rows and returns every ID of the user.</summary>
    public async Task<IReadOnlyList<JobListingIdentity>> EnsureAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rows = (await _projections.ListByUserAsync(userId, cancellationToken))
            .Where(row => row.ProfileId is not null
                && (row.Source == JobListingProjectionSources.ProfileMain
                    || row.Source == JobListingProjectionSources.ProfileArchive)
                && row.ListingKey.Length > 0
                && row.Link.Trim().Length > 0
                && row.Download.Trim().Length > 0)
            // The main tab wins over archives for the stored details.
            .OrderBy(row => row.Source == JobListingProjectionSources.ProfileMain ? 0 : 1)
            .GroupBy(row => (ProfileId: row.ProfileId!.Value, row.ListingKey))
            .Select(group => group.First())
            .ToList();

        await AssignLock.WaitAsync(cancellationToken);
        try
        {
            var identities = (await _identities.ListAsync(userId, cancellationToken)).ToList();
            var byKey = identities.ToDictionary(item => (item.ProfileId, item.ListingKey));
            var now = DateTimeOffset.UtcNow;
            var changed = false;
            var missing = new List<JobListingProjection>();
            foreach (var row in rows)
            {
                if (byKey.TryGetValue((row.ProfileId!.Value, row.ListingKey), out var existing))
                {
                    changed |= existing.Refresh(row.ProfileName, row.CompanyName, row.Position, row.Link.Trim(), row.Download.Trim(), now);
                }
                else
                {
                    missing.Add(row);
                }
            }

            if (missing.Count > 0)
            {
                // Number new jobs in the order their resumes were made; rows without a generation record go last.
                var createdAt = new Dictionary<(Guid, string), DateTimeOffset>();
                foreach (var profileId in missing.Select(row => row.ProfileId!.Value).Distinct())
                {
                    foreach (var generation in await _resumes.ListLatestGenerationsAsync(userId, profileId, cancellationToken))
                    {
                        createdAt[(profileId, generation.ListingKey)] = generation.CreatedAt;
                    }
                }

                var next = identities.Count == 0 ? 1 : identities.Max(item => item.Number) + 1;
                foreach (var row in missing
                    .OrderBy(row => createdAt.TryGetValue((row.ProfileId!.Value, row.ListingKey), out var at) ? at : DateTimeOffset.MaxValue)
                    .ThenBy(row => row.ProfileName, StringComparer.OrdinalIgnoreCase)
                    .ThenBy(row => row.RowNumber))
                {
                    var identity = JobListingIdentity.Create(
                        userId,
                        next++,
                        row.ProfileId!.Value,
                        row.ListingKey,
                        row.ProfileName,
                        row.CompanyName,
                        row.Position,
                        row.Link.Trim(),
                        row.Download.Trim(),
                        createdAt.TryGetValue((row.ProfileId!.Value, row.ListingKey), out var at) ? at : now);
                    await _identities.AddAsync(identity, cancellationToken);
                    identities.Add(identity);
                }

                changed = true;
                _logger.LogInformation("Job IDs: {Count} new for user={UserId}", missing.Count, userId);
            }

            if (changed)
            {
                await _identities.SaveChangesAsync(cancellationToken);
            }

            return identities;
        }
        finally
        {
            AssignLock.Release();
        }
    }

    /// <summary>Assigns IDs, then writes them into each profile main tab's ID column (only cells that differ).</summary>
    public async Task SyncAsync(Guid userId, CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .Where(profile => !string.IsNullOrWhiteSpace(profile.SpreadsheetId))
            .ToArray();
        if (profiles.Length == 0)
        {
            return;
        }

        var codes = (await EnsureAsync(userId, cancellationToken))
            .ToDictionary(item => (item.ProfileId, item.ListingKey), item => item.Code);
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        foreach (var profile in profiles)
        {
            var values = new Dictionary<int, string>();
            foreach (var row in await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken))
            {
                if (codes.TryGetValue((profile.Id, row.ListingKey), out var code))
                {
                    values[row.RowNumber] = code;
                }
            }

            var changed = await _sheets.WriteProfileListingIdsAsync(
                access.AccessToken,
                profile.SpreadsheetId!,
                JobSheetNames.ProfileMainTab(profile.Title),
                values,
                cancellationToken);
            if (changed > 0)
            {
                _logger.LogInformation("Job IDs: {Changed} cells updated on {Profile}", changed, profile.Title);
            }
        }
    }
}
