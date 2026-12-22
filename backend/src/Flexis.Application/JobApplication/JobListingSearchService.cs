using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public sealed class JobListingSearchService
{
    public static readonly IReadOnlyList<string> StatusOptions =
    [
        "Applied",
        "Interview",
        "Banned",
        "Invalid",
        "Expired",
        "Other"
    ];

    private readonly IJobCatalogRepository _catalog;
    private readonly GoogleAccessTokenService _tokens;
    private readonly GoogleDriveLayoutService _driveLayout;
    private readonly IGoogleDriveGateway _drive;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly JobListingProjectionService _projections;
    private readonly JobListingIdentityService _identities;

    public JobListingSearchService(
        IJobCatalogRepository catalog,
        GoogleAccessTokenService tokens,
        GoogleDriveLayoutService driveLayout,
        IGoogleDriveGateway drive,
        IGoogleSheetsWorkspace sheets,
        JobListingProjectionService projections,
        JobListingIdentityService identities)
    {
        _identities = identities;
        _catalog = catalog;
        _tokens = tokens;
        _driveLayout = driveLayout;
        _drive = drive;
        _sheets = sheets;
        _projections = projections;
    }

    public async Task<JobSearchMetaDto> GetMetaAsync(Guid userId, CancellationToken cancellationToken)
    {
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var folders = await _driveLayout.EnsureAsync(userId, access.AccessToken, cancellationToken);
        var searchBase = await EnsureSearchBaseAsync(access.AccessToken, folders.WorkspaceFolderId, cancellationToken);
        var profiles = await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        var profileOptions = profiles
            .OrderBy(item => item.Title, StringComparer.OrdinalIgnoreCase)
            .Select(item => new JobSearchProfileOptionDto(item.Id, item.Title))
            .ToList();

        var searchRows = await _projections.ListSearchBaseAsync(userId, cancellationToken);
        var known = profileOptions
            .Select(item => item.Title)
            .ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var title in searchRows
            .Select(row => row.ProfileName.Trim())
            .Where(title => title.Length > 0 && known.Add(title))
            .OrderBy(title => title, StringComparer.OrdinalIgnoreCase))
        {
            profileOptions.Add(new JobSearchProfileOptionDto(null, title));
        }

        return new JobSearchMetaDto(
            profileOptions,
            StatusOptions,
            searchBase.SpreadsheetUrl,
            searchBase.SpreadsheetId);
    }

    public async Task<JobSearchResultDto> SearchAsync(
        Guid userId,
        JobSearchRequest request,
        CancellationToken cancellationToken)
    {
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var folders = await _driveLayout.EnsureAsync(userId, access.AccessToken, cancellationToken);
        var searchBase = await EnsureSearchBaseAsync(access.AccessToken, folders.WorkspaceFolderId, cancellationToken);
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id);
        var queryProfile = NormalizeOptional(request.Profile);
        var queryCompany = NormalizeOptional(request.CompanyName);
        var queryPosition = NormalizeOptional(request.Position);
        var queryLink = NormalizeOptional(request.Link);
        var queryJd = NormalizeOptional(request.Jd);
        var queryStatus = NormalizeOptional(request.Status);
        var queryIdText = NormalizeOptional(request.Id);
        int? queryId = null;
        if (queryIdText is not null)
        {
            queryId = JobListingIdentity.ParseCode(queryIdText)
                ?? throw new ValidationFailedException($"\"{queryIdText}\" isn't a job ID. Enter it like FX-00123 (or just 123).");
        }

        var projected = await _projections.ListByUserAsync(userId, cancellationToken);
        if (projected.Count == 0)
        {
            await _projections.SyncDirtyAsync(userId, cancellationToken);
            projected = await _projections.ListByUserAsync(userId, cancellationToken);
        }

        var identities = await _identities.EnsureAsync(userId, cancellationToken);
        var identityByKey = identities.ToDictionary(item => (item.ProfileId, item.ListingKey));
        var matchedIdentities = new HashSet<Guid>();

        var candidates = new List<ScoredCandidate>();
        var scanned = 0;
        foreach (var row in projected)
        {
            scanned++;
            JobListingIdentity? identity = null;
            if (row.ProfileId is Guid rowProfileId)
            {
                identityByKey.TryGetValue((rowProfileId, row.ListingKey), out identity);
            }

            if (queryId is not null && identity?.Number != queryId)
            {
                continue;
            }

            var score = JobListingSearchRanker.Score(
                row.ProfileName,
                row.CompanyName,
                row.Position,
                row.Link,
                row.Jd,
                row.Status,
                queryProfile,
                queryCompany,
                queryPosition,
                queryLink,
                queryJd,
                queryStatus);
            if (score is null)
            {
                continue;
            }

            var spreadsheetUrl = searchBase.SpreadsheetUrl;
            Guid? profileId = row.ProfileId;
            if ((row.Source == JobListingProjectionSources.ProfileMain
                    || row.Source == JobListingProjectionSources.ProfileArchive)
                && row.ProfileId is Guid id
                && profiles.TryGetValue(id, out var profile))
            {
                spreadsheetUrl = profile.Url;
            }

            if (identity is not null)
            {
                matchedIdentities.Add(identity.Id);
            }

            candidates.Add(new ScoredCandidate(
                score.Value,
                row.ProfileName,
                row.CompanyName,
                row.Position,
                row.Link,
                row.Jd,
                row.Download,
                row.Status,
                row.Issue,
                SourceLabel(row),
                spreadsheetUrl,
                profileId,
                identity?.Code ?? string.Empty,
                ResumeUrl(row.Download, identity)));
        }

        // An ID whose row is no longer on any sheet still resolves, from what Flexis stored when it was given.
        if (queryId is not null
            && identities.FirstOrDefault(item => item.Number == queryId) is { } stored
            && !matchedIdentities.Contains(stored.Id))
        {
            var storedProfile = profiles.GetValueOrDefault(stored.ProfileId);
            var score = JobListingSearchRanker.Score(
                storedProfile?.Title ?? stored.ProfileName,
                stored.CompanyName,
                stored.Position,
                stored.Link,
                string.Empty,
                string.Empty,
                queryProfile,
                queryCompany,
                queryPosition,
                queryLink,
                queryJd,
                queryStatus);
            if (score is not null)
            {
                candidates.Add(new ScoredCandidate(
                    score.Value,
                    storedProfile?.Title ?? stored.ProfileName,
                    stored.CompanyName,
                    stored.Position,
                    stored.Link,
                    string.Empty,
                    stored.ResumeUrl,
                    string.Empty,
                    string.Empty,
                    "id-record",
                    storedProfile?.Url ?? searchBase.SpreadsheetUrl,
                    stored.ProfileId,
                    stored.Code,
                    stored.ResumeUrl));
            }
        }

        var ranked = candidates
            .OrderByDescending(item => item.Score)
            .ThenBy(item => item.Profile, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.CompanyName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Position, StringComparer.OrdinalIgnoreCase)
            .Select((item, index) => new JobSearchHitDto(
                index + 1,
                item.Score,
                item.Profile,
                item.CompanyName,
                item.Position,
                item.Link,
                item.Jd,
                item.Download,
                item.Status,
                item.Issue,
                item.Source,
                item.SpreadsheetUrl,
                item.ProfileId,
                item.ListingId,
                item.ResumeUrl))
            .ToList();

        return new JobSearchResultDto(ranked, scanned, searchBase.SpreadsheetUrl);
    }

    private async Task<CreatedSpreadsheet> EnsureSearchBaseAsync(
        string accessToken,
        string workspaceFolderId,
        CancellationToken cancellationToken)
    {
        var existingId = await _drive.FindSpreadsheetAsync(
            accessToken,
            FlexisDriveLayout.SearchBaseFileName,
            workspaceFolderId,
            cancellationToken);
        var workbook = await _sheets.EnsureSearchBaseWorkbookAsync(
            accessToken,
            workspaceFolderId,
            existingId,
            cancellationToken);
        await _drive.MoveFileToFolderAsync(
            accessToken,
            workbook.SpreadsheetId,
            workspaceFolderId,
            cancellationToken);
        return workbook;
    }

    private static string? NormalizeOptional(string? value)
    {
        var trimmed = value?.Trim() ?? string.Empty;
        return trimmed.Length == 0 ? null : trimmed;
    }

    private static string SourceLabel(JobListingProjection row)
    {
        if (row.Source == JobListingProjectionSources.SearchBase)
        {
            return "search-base";
        }

        if (row.Source == JobListingProjectionSources.ProfileArchive)
        {
            return string.IsNullOrWhiteSpace(row.ArchiveTab)
                ? "profile-archive"
                : $"profile-archive:{row.ArchiveTab.Trim()}";
        }

        return "profile";
    }

    private sealed record ScoredCandidate(
        double Score,
        string Profile,
        string CompanyName,
        string Position,
        string Link,
        string Jd,
        string Download,
        string Status,
        string Issue,
        string Source,
        string SpreadsheetUrl,
        Guid? ProfileId,
        string ListingId,
        string ResumeUrl);

    /// <summary>The row's Download link when it is a URL, else the one stored with the job ID.</summary>
    private static string ResumeUrl(string download, JobListingIdentity? identity)
    {
        var value = download.Trim();
        if (value.StartsWith("http://", StringComparison.OrdinalIgnoreCase)
            || value.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return value;
        }

        return identity?.ResumeUrl ?? string.Empty;
    }
}
