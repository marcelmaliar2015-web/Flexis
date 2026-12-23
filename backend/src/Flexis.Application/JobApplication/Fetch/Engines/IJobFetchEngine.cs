using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch.Engines;

/// <summary>A provider adapter: reads jobs and offers them to the run pipeline until it wants no more.</summary>
public interface IJobFetchEngine
{
    string Key { get; }

    /// <summary>
    /// Reads jobs for one run. Sets <see cref="FetchEngineContext.Progress"/> status and notes; throws on failures
    /// the run should report (session expired, provider unavailable).
    /// </summary>
    Task RunAsync(FetchEngineContext context, CancellationToken cancellationToken);
}

/// <summary>What an engine gets for one run.</summary>
public sealed class FetchEngineContext(
    Guid userId,
    JobFetchFeed feed,
    FeedEngineSettings settings,
    FetchRunPipeline pipeline,
    FetchRunProgress run,
    FetchEngineProgress progress)
{
    public Guid UserId { get; } = userId;

    public JobFetchFeed Feed { get; } = feed;

    public FeedEngineSettings Settings { get; } = settings;

    public FetchRunPipeline Pipeline { get; } = pipeline;

    public FetchJobFilter Filter => Pipeline.Filter;

    public FetchRunProgress Run { get; } = run;

    public FetchEngineProgress Progress { get; } = progress;

    /// <summary>True while the feed has room and this engine is under its own limit.</summary>
    public bool WantsMore => !Pipeline.IsFull && (Settings.MaxNewJobs is not { } max || Progress.Added < max);

    public FetchOfferResult Offer(FetchedJob job, bool counted = false) => Pipeline.Offer(job, Progress, counted);

    /// <summary>How this engine adds companies to the directory: "off", "matching" or "all" (see <see cref="FeedEngineSettings"/>).</summary>
    public string CompanyLookup =>
        Settings.CompanyLookup
        ?? (Settings.Engine == FetchEngines.Himalayas && Feed.CompanyLookups > 0 ? FeedEngineSettings.LookupMatching : FeedEngineSettings.LookupOff);

    /// <summary>Whether a fetched job's company should be considered for the directory (never in a preview).</summary>
    public bool WantsCompanyOf(FetchedJob job) => !Run.IsPreview && CompanyLookup switch
    {
        FeedEngineSettings.LookupAll => true,
        FeedEngineSettings.LookupMatching => Filter.FitsIgnoringAge(job),
        _ => false,
    };

    /// <summary>Hands the companies seen this run to the lookup queue and notes the outcome.</summary>
    public async Task CollectCompaniesAsync(BoardLookupService lookups, IReadOnlyCollection<CompanySighting> sightings, CancellationToken cancellationToken)
    {
        if (sightings.Count == 0)
        {
            return;
        }

        try
        {
            var (added, queued) = await lookups.CollectAsync(UserId, Settings.Engine, sightings, cancellationToken);
            var companies = sightings.Select(item => FetchKeys.CompanyKey(item.Company)).Where(key => key.Length > 0).Distinct().Count();
            Progress.AddNote(
                $"Company directory: {companies} compan{(companies == 1 ? "y" : "ies")} seen"
                + (added > 0 ? $", {added} added from direct Greenhouse / Lever / Ashby links" : string.Empty)
                + (queued > 0 ? $", {queued} queued for lookup" : string.Empty)
                + ".");
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            Progress.AddNote($"Could not update the company directory: {exception.Message}");
        }
    }

    public void Say(string message) => Run.Message = $"{FetchEngines.Name(Settings.Engine)}: {message}";
}

/// <summary>Polite random pause between provider requests.</summary>
internal static class FetchPace
{
    public static Task PauseAsync(int minMs, int maxMs, CancellationToken cancellationToken) =>
        Task.Delay(Random.Shared.Next(minMs, maxMs), cancellationToken);
}
