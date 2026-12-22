using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.Assistant;

/// <summary>Filter chip options of the Search tab.</summary>
public sealed record AssistantSearchMetaDto(IReadOnlyList<string> Profiles, IReadOnlyList<string> Statuses, IReadOnlyList<string> Sources);

/// <summary>The assistant's Search tab: smart query + filter chips over the sheet index, no AI and no Google calls.</summary>
public sealed class AssistantSearchService
{
    private readonly IAssistantJobSource _jobs;
    private readonly IJobCatalogRepository _catalog;

    public AssistantSearchService(IAssistantJobSource jobs, IJobCatalogRepository catalog)
    {
        _jobs = jobs;
        _catalog = catalog;
    }

    public async Task<AssistantSearchMetaDto> MetaAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(groupId, JobCatalogKind.Profile, cancellationToken))
            .Select(item => item.Title)
            .Where(title => !string.IsNullOrWhiteSpace(title))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(title => title, StringComparer.OrdinalIgnoreCase)
            .ToList();
        return new AssistantSearchMetaDto(profiles, JobListingSearchService.StatusOptions, ["profile", "archive", "search-base"]);
    }

    public async Task<AssistantSearchResultDto> SearchAsync(
        Guid groupId,
        AssistantSearchRequest request,
        CancellationToken cancellationToken)
    {
        var query = AssistantQueryParser.Parse(request.Query);
        var filters = new AssistantSearchFilters(request.Profile, request.Status, request.Source);
        var limit = Math.Clamp(request.Limit ?? AssistantJobSearch.DefaultLimit, 1, AssistantJobSearch.MaxLimit);
        var noFilters = string.IsNullOrWhiteSpace(request.Profile)
            && string.IsNullOrWhiteSpace(request.Status)
            && string.IsNullOrWhiteSpace(request.Source);
        if (query.IsEmpty && noFilters)
        {
            return new AssistantSearchResultDto([], 0, 0, query.ToDto());
        }

        var snapshot = await _jobs.LoadAsync(groupId, cancellationToken);
        var outcome = AssistantJobSearch.Search(snapshot, query, filters, limit);
        return new AssistantSearchResultDto(outcome.Hits, outcome.Total, snapshot.Scanned, query.ToDto());
    }
}
