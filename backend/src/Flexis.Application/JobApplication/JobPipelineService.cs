using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public sealed class JobPipelineService
{
    private readonly IJobPipelineRepository _entries;
    private readonly IJobCatalogRepository _items;
    private readonly IJobProfileBannedRepository _banned;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly GoogleDriveLayoutService _driveLayout;
    private readonly JobFinancialService _financial;
    private readonly IJobListingCopyRepository _copies;
    private readonly JobListingProjectionService _projections;
    private readonly JobApplicationActivity _activity;
    private readonly JobPipelineLocks _locks;

    public JobPipelineService(
        IJobPipelineRepository entries,
        IJobCatalogRepository items,
        IJobProfileBannedRepository banned,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        GoogleDriveLayoutService driveLayout,
        JobFinancialService financial,
        IJobListingCopyRepository copies,
        JobListingProjectionService projections,
        JobApplicationActivity activity,
        JobPipelineLocks locks)
    {
        _locks = locks;
        _entries = entries;
        _items = items;
        _banned = banned;
        _tokens = tokens;
        _sheets = sheets;
        _driveLayout = driveLayout;
        _financial = financial;
        _copies = copies;
        _projections = projections;
        _activity = activity;
    }

    public async Task<JobPipelineBoardDto> GetBoardAsync(Guid userId, CancellationToken cancellationToken)
    {
        try
        {
            var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
            await _driveLayout.EnsureFoldersAsync(userId, access.AccessToken, cancellationToken);
        }
        catch (ValidationFailedException)
        {
        }
        catch (GoogleOAuthException)
        {
        }

        var profiles = await _items.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        var sources = await _items.ListAsync(userId, JobCatalogKind.Source, cancellationToken);

        var sourceOptions = new List<JobPipelineSourceOptionDto>(sources.Count);
        foreach (var source in sources)
        {
            IReadOnlyList<SourceLocationDto> locations = [];
            if (!string.IsNullOrWhiteSpace(source.SpreadsheetId))
            {
                locations = await ListSourceLocations(userId, source, cancellationToken, tolerateGoogleErrors: true);
            }

            sourceOptions.Add(new JobPipelineSourceOptionDto(source.Id, source.Title, locations));
        }

        var stored = await _entries.ListAsync(userId, cancellationToken);
        var entries = stored.Select(entry =>
        {
            var source = sourceOptions.FirstOrDefault(option => option.Id == entry.SourceId);
            var location = source?.Locations.FirstOrDefault(item => item.SheetId == entry.LocationSheetId);
            return new JobPipelineEntryDto(
                entry.Id,
                entry.ProfileId,
                entry.SourceId,
                entry.LocationSheetId,
                location?.Name ?? entry.LocationName,
                entry.CreatedAt);
        }).ToArray();

        return new JobPipelineBoardDto(
            entries,
            profiles.Select(profile => new JobPipelineOptionDto(profile.Id, profile.Title)).ToArray(),
            sourceOptions);
    }

    public async Task<JobPipelineEntryDto> CreateAsync(
        Guid userId,
        JobPipelineWriteRequest request,
        CancellationToken cancellationToken)
    {
        var resolved = await ResolveAsync(userId, request, null, cancellationToken);
        var settings = await _financial.GetOrCreateSettingsAsync(userId, cancellationToken);
        resolved.SetRates(settings.ApplyRate, settings.BonusRate);
        await _entries.AddAsync(resolved, cancellationToken);
        await _entries.SaveChangesAsync(cancellationToken);
        var description = await DescribeAsync(resolved, cancellationToken);
        await _activity.WriteAsync(
            userId,
            "pipeline",
            "create",
            $"Added {description.ProfileTitle} to the pipeline",
            $"{description.ProfileTitle} is paired with {description.SourceTitle} · {description.LocationName}. Apply rate {resolved.ApplyRate}, bonus rate {resolved.BonusRate}.",
            cancellationToken);
        return ToDto(resolved);
    }

    public async Task<JobPipelineEntryDto> UpdateAsync(
        Guid userId,
        Guid id,
        JobPipelineWriteRequest request,
        CancellationToken cancellationToken)
    {
        var entry = await RequireEntry(userId, id, cancellationToken);
        var resolved = await ResolveAsync(userId, request, id, cancellationToken);
        entry.Replace(resolved.ProfileId, resolved.SourceId, resolved.LocationSheetId, resolved.LocationName);
        await _entries.SaveChangesAsync(cancellationToken);
        var description = await DescribeAsync(entry, cancellationToken);
        await _activity.WriteAsync(
            userId,
            "pipeline",
            "update",
            $"Changed pipeline pairing for {description.ProfileTitle}",
            $"{description.ProfileTitle} now uses {description.SourceTitle} · {description.LocationName}.",
            cancellationToken);
        return ToDto(entry);
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var entry = await RequireEntry(userId, id, cancellationToken);
        var description = await DescribeAsync(entry, cancellationToken);
        _entries.Remove(entry);
        await _entries.SaveChangesAsync(cancellationToken);
        await _activity.WriteAsync(
            userId,
            "pipeline",
            "delete",
            $"Removed {description.ProfileTitle} from the pipeline",
            $"{description.ProfileTitle} · {description.SourceTitle} · {description.LocationName} was removed. Listings already on the profile sheet were left in place.",
            cancellationToken);
    }

    public async Task DeleteAllAsync(Guid userId, CancellationToken cancellationToken)
    {
        var entries = await _entries.ListAsync(userId, cancellationToken);
        await _entries.RemoveAllAsync(userId, cancellationToken);
        await _entries.SaveChangesAsync(cancellationToken);
        if (entries.Count == 0)
        {
            return;
        }

        await _activity.WriteAsync(
            userId,
            "pipeline",
            "delete-all",
            entries.Count == 1
                ? "Removed 1 pipeline entry"
                : $"Removed {entries.Count} pipeline entries",
            "Every pipeline pairing for this account was deleted. Profile sheets and listings were not deleted.",
            cancellationToken);
    }

    public async Task<JobPipelineUpdateResultDto> ApplyAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await ApplyCoreAsync(userId, id, cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        var entry = await RequireEntry(userId, id, cancellationToken);
        var description = await DescribeAsync(entry, cancellationToken);
        await _activity.WriteAsync(
            userId,
            "pipeline",
            "update-listings",
            $"Updated listings for {description.ProfileTitle}",
            $"Copied {result.Added} listing(s) from {description.SourceTitle} · {description.LocationName} onto the {description.ProfileTitle} main tab. Skipped {result.Skipped} duplicate(s). Blocked {result.Banned} banned company match(es).",
            cancellationToken);
        return result;
    }

    public async Task<JobPipelineUpdateResultDto> ApplyAllAsync(Guid userId, CancellationToken cancellationToken)
    {
        var entries = await _entries.ListAsync(userId, cancellationToken);
        var added = 0;
        var skipped = 0;
        var banned = 0;
        foreach (var entry in entries)
        {
            var result = await ApplyCoreAsync(userId, entry.Id, cancellationToken);
            added += result.Added;
            skipped += result.Skipped;
            banned += result.Banned;
        }

        JobFinancialService.InvalidateBoardCache(userId);

        if (entries.Count > 0)
        {
            await _activity.WriteAsync(
                userId,
                "pipeline",
                "update-all",
                entries.Count == 1
                    ? "Ran Update All on 1 pipeline row"
                    : $"Ran Update All on {entries.Count} pipeline rows",
                $"Copied {added} listing(s) onto profile main tabs. Skipped {skipped} duplicate(s). Blocked {banned} banned company match(es).",
                cancellationToken);
        }

        return new JobPipelineUpdateResultDto(added, skipped, banned);
    }

    private async Task<JobPipelineUpdateResultDto> ApplyCoreAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        using var gate = await _locks.AcquireAsync(userId, cancellationToken);
        return await ApplyCoreLockedAsync(userId, id, cancellationToken);
    }

    private async Task<JobPipelineUpdateResultDto> ApplyCoreLockedAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var entry = await RequireEntry(userId, id, cancellationToken);
        var profile = await RequireCatalog(userId, entry.ProfileId, JobCatalogKind.Profile, cancellationToken);
        var source = await RequireCatalog(userId, entry.SourceId, JobCatalogKind.Source, cancellationToken);
        if (string.IsNullOrWhiteSpace(profile.SpreadsheetId) || string.IsNullOrWhiteSpace(source.SpreadsheetId))
        {
            throw new ValidationFailedException("Profile and source must have a Google Sheet.");
        }

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var sourceSheets = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
        var location = sourceSheets.FirstOrDefault(sheet => sheet.SheetId == entry.LocationSheetId)
            ?? throw new NotFoundException("Source location was not found.");
        var profileSheets = await _sheets.ListSheetsAsync(access.AccessToken, profile.SpreadsheetId, cancellationToken);
        var main = RequireMainProfileSheet(profileSheets, profile.Title);

        try
        {
            await _sheets.StampSourceRowsAsync(
                access.AccessToken,
                source.SpreadsheetId,
                location.Name,
                DateTimeOffset.UtcNow,
                cancellationToken);
        }
        catch (GoogleOAuthException)
        {
            // The Added stamp is a convenience; never block copying listings over it.
        }

        var bans = await _banned.ListByProfileIdAsync(entry.ProfileId, cancellationToken);
        var sourceRows = await _sheets.ReadListingSheetRowsAsync(
            access.AccessToken,
            source.SpreadsheetId,
            location.Name,
            cancellationToken);
        var sourceAdded = await _sheets.ReadAddedTimesAsync(
            access.AccessToken,
            source.SpreadsheetId,
            location.Name,
            JobWorkbookKind.Source,
            cancellationToken);
        // Each listing carries its source Added time onto the profile sheet; it drives the 24-hour Status lock.
        var incoming = sourceRows
            .Select(row => sourceAdded.TryGetValue(row.RowNumber, out var addedAt)
                ? row.Listing with { AddedAt = addedAt }
                : row.Listing)
            .ToArray();
        await _sheets.EnsureProfileAddedColumnAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            main.Name,
            cancellationToken);
        var existingRows = await _sheets.CompactListingRowsAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            main.Name,
            cancellationToken);
        await BackfillProfileAddedAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            main.Name,
            existingRows,
            incoming,
            cancellationToken);
        var seen = new HashSet<string>(
            existingRows.Select(row => JobFinancialRules.ListingKey(row.Listing)),
            StringComparer.Ordinal);
        var fresh = new List<JobListingRow>();
        var skipped = 0;
        var banned = 0;
        foreach (var listing in incoming)
        {
            if (listing.IsEmpty)
            {
                continue;
            }

            if (MatchingBan(listing.CompanyName, bans) is not null)
            {
                banned++;
                continue;
            }

            if (!seen.Add(JobFinancialRules.ListingKey(listing)))
            {
                skipped++;
                continue;
            }

            fresh.Add(listing);
        }

        var lastDataRow = existingRows.Count == 0
            ? 1
            : existingRows.Max(row => row.RowNumber);
        if (fresh.Count > 0)
        {
            await _sheets.AppendListingsAsync(
                access.AccessToken,
                profile.SpreadsheetId,
                main.Name,
                fresh,
                cancellationToken);
        }

        await _sheets.RewriteUrlColumnsAsHyperlinksAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            main.Name,
            cancellationToken);

        // Only rows this Update actually copied (not the duplicates it skipped), so "added today" is real.
        var todayKeys = fresh
            .Select(JobFinancialRules.ListingKey)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        await SaveCopyBatchAsync(
            userId,
            entry.ProfileId,
            entry.Id,
            todayKeys,
            cancellationToken);

        var projectedRows = existingRows
            .Concat(
                fresh.Select((listing, offset) =>
                    new JobListingSheetRow(lastDataRow + offset + 1, listing)))
            .ToList();
        await _projections.ReplaceProfileMainFromRowsAsync(
            userId,
            profile.Id,
            profile.Title,
            projectedRows,
            cancellationToken);
        await _projections.MarkSpreadsheetSyncedAsync(
            userId,
            access.AccessToken,
            profile.SpreadsheetId,
            cancellationToken);

        // Status stays editable for 24 hours after a row's Added time; Issue stays editable on every row.
        await _sheets.ProtectWorkbookAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            access.OwnerEmail,
            JobWorkbookKind.Profile,
            cancellationToken);
        await _sheets.ProtectWorkbookAsync(
            access.AccessToken,
            source.SpreadsheetId,
            access.OwnerEmail,
            JobWorkbookKind.Source,
            cancellationToken);

        return new JobPipelineUpdateResultDto(fresh.Count, skipped, banned);
    }

    /// <summary>
    /// Rows copied before profile sheets had an Added column get the time from the matching source row.
    /// Rows no longer in the source stay blank, which keeps their Status locked.
    /// </summary>
    private async Task BackfillProfileAddedAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        IReadOnlyList<JobListingSheetRow> existingRows,
        IReadOnlyList<JobListingRow> incoming,
        CancellationToken cancellationToken)
    {
        if (existingRows.Count == 0)
        {
            return;
        }

        var sourceTimes = new Dictionary<string, DateTimeOffset>(StringComparer.Ordinal);
        foreach (var listing in incoming)
        {
            if (!listing.IsEmpty && listing.AddedAt is { } at)
            {
                sourceTimes.TryAdd(JobFinancialRules.ListingKey(listing), at);
            }
        }

        if (sourceTimes.Count == 0)
        {
            return;
        }

        var profileTimes = await _sheets.ReadAddedTimesAsync(
            accessToken,
            spreadsheetId,
            mainSheetName,
            JobWorkbookKind.Profile,
            cancellationToken);
        var missing = new Dictionary<int, DateTimeOffset>();
        foreach (var row in existingRows)
        {
            if (!profileTimes.ContainsKey(row.RowNumber)
                && sourceTimes.TryGetValue(JobFinancialRules.ListingKey(row.Listing), out var at))
            {
                missing[row.RowNumber] = at;
            }
        }

        await _sheets.WriteProfileAddedTimesAsync(accessToken, spreadsheetId, mainSheetName, missing, cancellationToken);
    }

    private async Task SaveCopyBatchAsync(
        Guid userId,
        Guid profileId,
        Guid pipelineEntryId,
        IReadOnlyList<string> listingKeys,
        CancellationToken cancellationToken)
    {
        await _copies.AddBatchAsync(
            JobListingCopyBatch.Create(userId, profileId, pipelineEntryId, listingKeys),
            cancellationToken);
        await _copies.SaveChangesAsync(cancellationToken);
    }

    public async Task<JobPipelineForwardResultDto> ForwardAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var result = await ForwardCoreAsync(userId, id, cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        var entry = await RequireEntry(userId, id, cancellationToken);
        var description = await DescribeAsync(entry, cancellationToken);
        await _activity.WriteAsync(
            userId,
            "pipeline",
            "forward",
            $"Forwarded {description.ProfileTitle}",
            $"Archived the {description.ProfileTitle} main tab as {result.ArchivedSheetName} and created a new empty main tab named {result.MainSheetName}.",
            cancellationToken);
        return result;
    }

    public async Task<JobPipelineBatchForwardResultDto> ForwardAllAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var entries = await _entries.ListAsync(userId, cancellationToken);
        var forwardedProfiles = new HashSet<Guid>();
        var archiveNames = new List<string>();
        foreach (var entry in entries)
        {
            if (!forwardedProfiles.Add(entry.ProfileId))
            {
                continue;
            }

            var result = await ForwardCoreAsync(userId, entry.Id, cancellationToken);
            archiveNames.Add(result.ArchivedSheetName);
        }

        JobFinancialService.InvalidateBoardCache(userId);

        if (forwardedProfiles.Count > 0)
        {
            await _activity.WriteAsync(
                userId,
                "pipeline",
                "forward-all",
                forwardedProfiles.Count == 1
                    ? "Forwarded 1 profile sheet"
                    : $"Forwarded {forwardedProfiles.Count} profile sheets",
                forwardedProfiles.Count == 1
                    ? $"Archived the current main tab as {archiveNames[0]} and opened a new empty main tab."
                    : $"Archived main tabs as {string.Join(", ", archiveNames)} and opened a new empty main tab for each profile.",
                cancellationToken);
        }

        return new JobPipelineBatchForwardResultDto(forwardedProfiles.Count);
    }

    private async Task<JobPipelineForwardResultDto> ForwardCoreAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        using var gate = await _locks.AcquireAsync(userId, cancellationToken);
        return await ForwardCoreLockedAsync(userId, id, cancellationToken);
    }

    private async Task<JobPipelineForwardResultDto> ForwardCoreLockedAsync(
        Guid userId,
        Guid id,
        CancellationToken cancellationToken)
    {
        var entry = await RequireEntry(userId, id, cancellationToken);
        var profile = await RequireCatalog(userId, entry.ProfileId, JobCatalogKind.Profile, cancellationToken);
        if (string.IsNullOrWhiteSpace(profile.SpreadsheetId))
        {
            throw new ValidationFailedException("This profile has no Google Sheet.");
        }

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var profileSheets = await _sheets.ListSheetsAsync(access.AccessToken, profile.SpreadsheetId, cancellationToken);
        var main = RequireMainProfileSheet(profileSheets, profile.Title);
        var archiveName = JobSheetNames.NextArchiveTab(profileSheets.Select(sheet => sheet.Name));
        await _sheets.ReplaceProfileMainSheetAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            main.SheetId,
            archiveName,
            main.Name,
            cancellationToken);
        await _projections.ArchiveProfileMainAsync(userId, profile.Id, archiveName, cancellationToken);
        await _projections.MarkSpreadsheetSyncedAsync(
            userId,
            access.AccessToken,
            profile.SpreadsheetId,
            cancellationToken);
        await _sheets.ProtectWorkbookAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            access.OwnerEmail,
            JobWorkbookKind.Profile,
            cancellationToken);

        return new JobPipelineForwardResultDto(archiveName, main.Name);
    }

    private async Task<JobPipelineEntry> ResolveAsync(
        Guid userId,
        JobPipelineWriteRequest request,
        Guid? excludeId,
        CancellationToken cancellationToken)
    {
        var profile = await RequireCatalog(userId, request.ProfileId, JobCatalogKind.Profile, cancellationToken);
        var source = await RequireCatalog(userId, request.SourceId, JobCatalogKind.Source, cancellationToken);
        if (string.IsNullOrWhiteSpace(source.SpreadsheetId))
        {
            throw new ValidationFailedException("This source has no Google Sheet.");
        }

        var locations = await ListSourceLocations(userId, source, cancellationToken);
        var location = locations.FirstOrDefault(item => item.SheetId == request.LocationSheetId)
            ?? throw new NotFoundException("Source location was not found.");
        if (await _entries.ExistsAsync(
            userId,
            profile.Id,
            source.Id,
            location.SheetId,
            excludeId,
            cancellationToken))
        {
            throw new ConflictException("That profile and source location are already in the pipeline.");
        }

        return JobPipelineEntry.Create(userId, profile.Id, source.Id, location.SheetId, location.Name);
    }

    private async Task<IReadOnlyList<SourceLocationDto>> ListSourceLocations(
        Guid userId,
        JobCatalogItem source,
        CancellationToken cancellationToken,
        bool tolerateGoogleErrors = false)
    {
        try
        {
            return await ListSourceLocationsCore(userId, source, cancellationToken);
        }
        catch (GoogleOAuthException) when (tolerateGoogleErrors)
        {
            return [];
        }
    }

    private async Task<IReadOnlyList<SourceLocationDto>> ListSourceLocationsCore(
        Guid userId,
        JobCatalogItem source,
        CancellationToken cancellationToken)
    {
        try
        {
            var accessToken = await _tokens.GetAccessTokenAsync(userId, cancellationToken);
            var sheets = await _sheets.ListSheetsAsync(accessToken, source.SpreadsheetId, cancellationToken);
            return sheets.Select(sheet => new SourceLocationDto(sheet.SheetId, sheet.Name)).ToArray();
        }
        catch (GoogleOAuthException exception) when (GoogleOAuthErrors.IsCredentialFailure(exception.Message))
        {
            var access = await _tokens.ForceRefreshSheetAccessAsync(userId, cancellationToken);
            var sheets = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
            return sheets.Select(sheet => new SourceLocationDto(sheet.SheetId, sheet.Name)).ToArray();
        }
    }

    private async Task<JobPipelineEntry> RequireEntry(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return await _entries.GetByIdAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Pipeline entry was not found.");
    }

    private async Task<JobCatalogItem> RequireCatalog(
        Guid userId,
        Guid id,
        JobCatalogKind kind,
        CancellationToken cancellationToken)
    {
        var item = await _items.GetByIdAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException(kind == JobCatalogKind.Profile ? "Profile was not found." : "Source was not found.");
        if (item.Kind != kind)
        {
            throw new NotFoundException(kind == JobCatalogKind.Profile ? "Profile was not found." : "Source was not found.");
        }

        return item;
    }

    private async Task<(string ProfileTitle, string SourceTitle, string LocationName)> DescribeAsync(
        JobPipelineEntry entry,
        CancellationToken cancellationToken)
    {
        var profile = await _items.GetByIdAsync(entry.UserId, entry.ProfileId, cancellationToken);
        var source = await _items.GetByIdAsync(entry.UserId, entry.SourceId, cancellationToken);
        return (
            profile?.Title ?? "Unknown profile",
            source?.Title ?? "Unknown source",
            entry.LocationName);
    }

    private static SpreadsheetSheet RequireMainProfileSheet(
        IReadOnlyList<SpreadsheetSheet> sheets,
        string profileTitle)
    {
        var mainName = JobCatalogRules.SheetTabName(profileTitle);
        return sheets.FirstOrDefault(sheet => sheet.Name == mainName)
            ?? throw new ValidationFailedException("This profile has no main Google Sheet tab.");
    }

    private static JobPipelineEntryDto ToDto(JobPipelineEntry entry)
    {
        return new JobPipelineEntryDto(
            entry.Id,
            entry.ProfileId,
            entry.SourceId,
            entry.LocationSheetId,
            entry.LocationName,
            entry.CreatedAt);
    }

    private static string? MatchingBan(string companyName, IReadOnlyList<JobProfileBannedCompany> bans)
    {
        foreach (var ban in bans)
        {
            if (CompanyNameMatcher.IsMatch(companyName, ban.CompanyName))
            {
                return ban.CompanyName;
            }
        }

        return null;
    }
}
