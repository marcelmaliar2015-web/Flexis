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

    public void Say(string message) => Run.Message = $"{FetchEngines.Name(Settings.Engine)}: {message}";
}

/// <summary>Polite random pause between provider requests.</summary>
internal static class FetchPace
{
    public static Task PauseAsync(int minMs, int maxMs, CancellationToken cancellationToken) =>
        Task.Delay(Random.Shared.Next(minMs, maxMs), cancellationToken);
}
