using System.Collections.Concurrent;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.Assistant;

/// <summary>One job as the assistant sees it: the indexed sheet row joined with its job ID and status history.</summary>
/// <param name="SourceKind">profile | archive | search-base | id-record.</param>
/// <param name="Source">The label the existing search returns (profile, profile-archive:Tab, search-base, id-record).</param>
public sealed record AssistantJobRecord(
    Guid? ProfileId,
    string ProfileName,
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string Download,
    string Status,
    string Issue,
    string Source,
    string SourceKind,
    string SpreadsheetUrl,
    string ListingKey,
    int? IdNumber,
    string ListingId,
    string ResumeUrl,
    DateTimeOffset? AddedAt,
    DateTimeOffset? StatusChangedAt);

public sealed record AssistantStatusEvent(Guid ProfileId, string ListingKey, string Status, DateTimeOffset At);

public sealed record AssistantInterviewRecord(
    Guid ProfileId,
    string ListingKey,
    string Title,
    DateTimeOffset? ScheduledAt,
    string Status,
    DateTimeOffset HeldAt);

/// <summary>Everything the assistant may read for one group, loaded once per request.</summary>
public sealed record AssistantJobSnapshot(
    IReadOnlyList<AssistantJobRecord> Jobs,
    IReadOnlyList<AssistantStatusEvent> Events,
    IReadOnlyList<AssistantInterviewRecord> Interviews,
    IReadOnlyList<string> Profiles,
    int Scanned)
{
    public static readonly AssistantJobSnapshot Empty = new([], [], [], [], 0);
}

/// <summary>Loads the group's indexed jobs. Read-only: never assigns IDs, never writes sheets.</summary>
public interface IAssistantJobSource
{
    Task<AssistantJobSnapshot> LoadAsync(Guid groupId, CancellationToken cancellationToken);
}

/// <summary>Remembers each group's Search base spreadsheet URL so type-ahead searches make no Google calls.</summary>
public sealed class AssistantSearchBaseUrlCache
{
    private static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(30);
    private readonly ConcurrentDictionary<Guid, (string Url, DateTimeOffset At)> _urls = new();

    public bool TryGet(Guid groupId, out string url)
    {
        if (_urls.TryGetValue(groupId, out var entry) && DateTimeOffset.UtcNow - entry.At < Lifetime)
        {
            url = entry.Url;
            return true;
        }

        url = string.Empty;
        return false;
    }

    public void Set(Guid groupId, string url) => _urls[groupId] = (url, DateTimeOffset.UtcNow);
}

/// <summary>Default <see cref="IAssistantJobSource"/> over the sheet index (projections), job IDs, status events and interviews.</summary>
public sealed class AssistantJobSource : IAssistantJobSource
{
    private readonly JobListingProjectionService _projections;
    private readonly IJobListingIdentityRepository _identities;
    private readonly IJobCatalogRepository _catalog;
    private readonly IJobListingStatusRepository _statuses;
    private readonly IJobInterviewRepository _interviews;
    private readonly JobListingSearchService _search;
    private readonly AssistantSearchBaseUrlCache _searchBaseUrls;
    private readonly ILogger<AssistantJobSource> _logger;

    public AssistantJobSource(
        JobListingProjectionService projections,
        IJobListingIdentityRepository identities,
        IJobCatalogRepository catalog,
        IJobListingStatusRepository statuses,
        IJobInterviewRepository interviews,
        JobListingSearchService search,
        AssistantSearchBaseUrlCache searchBaseUrls,
        ILogger<AssistantJobSource> logger)
    {
        _projections = projections;
        _identities = identities;
        _catalog = catalog;
        _statuses = statuses;
        _interviews = interviews;
        _search = search;
        _searchBaseUrls = searchBaseUrls;
        _logger = logger;
    }

    public async Task<AssistantJobSnapshot> LoadAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var rows = await _projections.ListByUserAsync(groupId, cancellationToken);
        var identities = await _identities.ListAsync(groupId, cancellationToken);
        var profiles = (await _catalog.ListAsync(groupId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id);
        var events = (await _statuses.ListEventsSinceAsync(groupId, DateTimeOffset.MinValue, cancellationToken))
            .Select(item => new AssistantStatusEvent(item.ProfileId, item.ListingKey, item.Status, item.OccurredAt))
            .ToList();
        var interviews = (await _interviews.ListAsync(groupId, cancellationToken))
            .Select(item => new AssistantInterviewRecord(
                item.ProfileId,
                item.ListingKey,
                item.Title,
                item.ScheduledAt,
                item.Status.ToString(),
                item.ScheduledAt ?? item.StatusChangedAt ?? item.UpdatedAt))
            .ToList();
        var searchBaseUrl = rows.Any(row => row.Source == JobListingProjectionSources.SearchBase)
            ? await SearchBaseUrlAsync(groupId, cancellationToken)
            : string.Empty;

        var identityByKey = identities
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .ToDictionary(group => group.Key, group => group.First());
        var firstEvent = new Dictionary<(Guid, string), DateTimeOffset>();
        var lastEvent = new Dictionary<(Guid, string), DateTimeOffset>();
        foreach (var item in events)
        {
            var key = (item.ProfileId, item.ListingKey);
            if (!firstEvent.TryGetValue(key, out var first) || item.At < first)
            {
                firstEvent[key] = item.At;
            }

            if (!lastEvent.TryGetValue(key, out var last) || item.At > last)
            {
                lastEvent[key] = item.At;
            }
        }

        var jobs = new List<AssistantJobRecord>(rows.Count);
        var matched = new HashSet<Guid>();
        foreach (var row in rows)
        {
            JobListingIdentity? identity = null;
            DateTimeOffset? statusAt = null;
            DateTimeOffset? addedAt = null;
            if (row.ProfileId is Guid profileId)
            {
                identityByKey.TryGetValue((profileId, row.ListingKey), out identity);
                statusAt = lastEvent.TryGetValue((profileId, row.ListingKey), out var last) ? last : null;
                addedAt = identity?.CreatedAt ?? (firstEvent.TryGetValue((profileId, row.ListingKey), out var first) ? first : null);
            }

            if (identity is not null)
            {
                matched.Add(identity.Id);
            }

            var kind = row.Source == JobListingProjectionSources.SearchBase ? "search-base"
                : row.Source == JobListingProjectionSources.ProfileArchive ? "archive"
                : "profile";
            var spreadsheetUrl = kind != "search-base"
                && row.ProfileId is Guid id
                && profiles.TryGetValue(id, out var profile)
                    ? profile.Url
                    : searchBaseUrl;
            jobs.Add(new AssistantJobRecord(
                row.ProfileId,
                row.ProfileName,
                row.CompanyName,
                row.Position,
                row.Link,
                row.Jd,
                row.Download,
                row.Status,
                row.Issue,
                SourceLabel(row),
                kind,
                spreadsheetUrl,
                row.ListingKey,
                identity?.Number,
                identity?.Code ?? string.Empty,
                ResumeUrl(row.Download, identity),
                addedAt,
                statusAt));
        }

        // Job IDs whose row left every sheet still resolve from what Flexis stored (same as the Search tab).
        foreach (var stored in identities.Where(item => !matched.Contains(item.Id)))
        {
            var profile = profiles.GetValueOrDefault(stored.ProfileId);
            jobs.Add(new AssistantJobRecord(
                stored.ProfileId,
                profile?.Title ?? stored.ProfileName,
                stored.CompanyName,
                stored.Position,
                stored.Link,
                string.Empty,
                stored.ResumeUrl,
                string.Empty,
                string.Empty,
                "id-record",
                "id-record",
                profile?.Url ?? string.Empty,
                stored.ListingKey,
                stored.Number,
                stored.Code,
                stored.ResumeUrl,
                stored.CreatedAt,
                lastEvent.TryGetValue((stored.ProfileId, stored.ListingKey), out var at) ? at : null));
        }

        var profileNames = profiles.Values.Select(item => item.Title)
            .Concat(rows.Select(row => row.ProfileName.Trim()))
            .Where(name => name.Length > 0)
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(name => name, StringComparer.OrdinalIgnoreCase)
            .ToList();
        return new AssistantJobSnapshot(jobs, events, interviews, profileNames, rows.Count);
    }

    private async Task<string> SearchBaseUrlAsync(Guid groupId, CancellationToken cancellationToken)
    {
        if (_searchBaseUrls.TryGet(groupId, out var cached))
        {
            return cached;
        }

        try
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(TimeSpan.FromSeconds(6));
            var meta = await _search.GetMetaAsync(groupId, timeout.Token);
            _searchBaseUrls.Set(groupId, meta.SearchBaseUrl);
            return meta.SearchBaseUrl;
        }
        catch (Exception exception) when (!cancellationToken.IsCancellationRequested)
        {
            // Cards still work without the sheet link; try again on a later request.
            _logger.LogInformation(exception, "Assistant: search base URL unavailable for group={GroupId}", groupId);
            return string.Empty;
        }
    }

    private static string SourceLabel(JobListingProjection row)
    {
        if (row.Source == JobListingProjectionSources.SearchBase)
        {
            return "search-base";
        }

        if (row.Source == JobListingProjectionSources.ProfileArchive)
        {
            return string.IsNullOrWhiteSpace(row.ArchiveTab) ? "profile-archive" : $"profile-archive:{row.ArchiveTab.Trim()}";
        }

        return "profile";
    }

    private static string ResumeUrl(string download, JobListingIdentity? identity)
    {
        var value = download.Trim();
        return AssistantLinks.IsHttpUrl(value) ? value : identity?.ResumeUrl ?? string.Empty;
    }
}
