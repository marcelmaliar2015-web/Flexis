using Flexis.Application.Google;

namespace Flexis.Application.JobApplication.Fetch;

public enum FetchOfferResult
{
    Added,
    AlreadyOnTab,
    AddedBefore,
    Filtered
}

/// <summary>
/// The one path every engine's jobs take: duplicate on the tab or earlier in this run (normalized link, canonical
/// ATS key, company + title), fetch history, preset filters, one job per company, then accept. Accepted jobs are
/// written to the sheet in batches; history is saved only after a write succeeded. In a preview nothing is
/// written and the first accepted jobs are kept as samples.
/// </summary>
public sealed class FetchRunPipeline
{
    public const int SaveBatchSize = 100;
    public const int MaxSamples = 25;

    private readonly FetchJobFilter _filter;
    private readonly FetchRunProgress _progress;
    private readonly HashSet<string> _seenLinks;
    private readonly HashSet<string> _seenRoles;
    private readonly HashSet<string> _companiesInTab;
    private readonly HashSet<string> _history;
    private readonly Func<IReadOnlyList<FetchedJob>, CancellationToken, Task> _write;
    private readonly Func<IReadOnlyList<string>, CancellationToken, Task> _remember;
    private readonly List<(FetchedJob Job, FetchEngineProgress Engine)> _fresh = [];
    private readonly Dictionary<string, int> _freshByCompany = new(StringComparer.Ordinal);
    private readonly HashSet<string> _savedCompanies = new(StringComparer.Ordinal);
    private int _saved;

    public FetchRunPipeline(
        FetchJobFilter filter,
        FetchRunProgress progress,
        IEnumerable<JobListingRow> tabRows,
        IEnumerable<string> companiesInTab,
        HashSet<string> history,
        Func<IReadOnlyList<FetchedJob>, CancellationToken, Task> write,
        Func<IReadOnlyList<string>, CancellationToken, Task> remember)
    {
        _filter = filter;
        _progress = progress;
        _history = history;
        _write = write;
        _remember = remember;
        _seenLinks = new HashSet<string>(StringComparer.Ordinal);
        _seenRoles = new HashSet<string>(StringComparer.Ordinal);
        foreach (var row in tabRows)
        {
            _seenLinks.UnionWith(FetchKeys.LinkKeys(row.Link));
            _seenRoles.Add(FetchKeys.RoleKey(row.CompanyName, row.Position));
        }

        _companiesInTab = new HashSet<string>(companiesInTab.Where(key => key.Length > 0), StringComparer.Ordinal);
    }

    public FetchJobFilter Filter => _filter;

    public bool IsFull => _fresh.Count >= _progress.Target;

    public int Count => _fresh.Count;

    public int Saved => _saved;

    public IReadOnlyList<FetchedJob> Accepted => _fresh.Select(item => item.Job).ToArray();

    /// <summary>Already on the tab or accepted earlier in this run (cheap check before an engine fetches details).</summary>
    public bool IsDuplicate(FetchedJob job) =>
        JobKeys(job).Any(_seenLinks.Contains) || _seenRoles.Contains(FetchKeys.RoleKey(job.Company, job.Position));

    /// <summary>Added by an earlier run (history).</summary>
    public bool WasAddedBefore(FetchedJob job) =>
        JobKeys(job).Any(_history.Contains);

    /// <summary>
    /// Every identity of a job: its normalized link, the canonical ATS key read from the link, and the engine's own
    /// id ("greenhouse:123" equals the canonical key another engine reads from a Greenhouse link).
    /// </summary>
    public static IEnumerable<string> JobKeys(FetchedJob job) =>
        FetchKeys.LinkKeys(job.Link).Append(job.HistoryKey).Distinct(StringComparer.Ordinal);

    /// <summary>Counts a job an engine rejected before offering it (light pre-filter).</summary>
    public void CountRead(FetchEngineProgress engine)
    {
        _progress.Read++;
        engine.Read++;
    }

    public void CountSkipped(FetchEngineProgress engine)
    {
        _progress.Skipped++;
        engine.Skipped++;
    }

    public void CountAddedBefore(FetchEngineProgress engine)
    {
        _progress.Checked++;
        engine.Checked++;
    }

    public void Reject(FetchEngineProgress engine, FetchFilterReason reason) => _progress.Reject(engine, reason);

    /// <summary>Offers one job (already counted as read when <paramref name="counted"/>).</summary>
    public FetchOfferResult Offer(FetchedJob job, FetchEngineProgress engine, bool counted = false)
    {
        if (!counted)
        {
            CountRead(engine);
        }

        var linkKeys = JobKeys(job).ToArray();
        var roleKey = FetchKeys.RoleKey(job.Company, job.Position);
        if (linkKeys.Any(_seenLinks.Contains) || _seenRoles.Contains(roleKey))
        {
            CountSkipped(engine);
            return FetchOfferResult.AlreadyOnTab;
        }

        if (WasAddedBefore(job))
        {
            CountAddedBefore(engine);
            return FetchOfferResult.AddedBefore;
        }

        if (_filter.Check(job) is { } reason)
        {
            Reject(engine, reason);
            return FetchOfferResult.Filtered;
        }

        if (_filter.OnePerCompany)
        {
            var companyKey = FetchKeys.CompanyKey(job.Company);
            if (companyKey.Length > 0 && _companiesInTab.Contains(companyKey))
            {
                Reject(engine, FetchFilterReason.CompanyAlreadyInTab);
                return FetchOfferResult.Filtered;
            }

            if (companyKey.Length > 0 && _savedCompanies.Contains(companyKey))
            {
                Reject(engine, FetchFilterReason.SameCompanyInRun);
                return FetchOfferResult.Filtered;
            }

            if (companyKey.Length > 0 && _freshByCompany.TryGetValue(companyKey, out var index))
            {
                // Keep the better title for this company (Preferred titles first, else the first one found).
                if (_filter.PreferenceScore(job.Position) > _filter.PreferenceScore(_fresh[index].Job.Position))
                {
                    _fresh[index].Engine.Added--;
                    _fresh[index] = (job, engine);
                    engine.Added++;
                    _seenRoles.Add(roleKey);
                    _seenLinks.UnionWith(linkKeys);
                }

                Reject(engine, FetchFilterReason.SameCompanyInRun);
                return FetchOfferResult.Filtered;
            }

            if (companyKey.Length > 0)
            {
                _freshByCompany[companyKey] = _fresh.Count;
            }
        }

        _seenLinks.UnionWith(linkKeys);
        _seenRoles.Add(roleKey);
        _fresh.Add((job, engine));
        engine.Added++;
        _progress.Added = _fresh.Count;
        return FetchOfferResult.Added;
    }

    /// <summary>Writes pending jobs once a full batch is waiting.</summary>
    public Task CheckpointIfNeededAsync(CancellationToken cancellationToken) =>
        _fresh.Count - _saved >= SaveBatchSize ? FlushAsync(cancellationToken) : Task.CompletedTask;

    /// <summary>Writes every pending job, then records them in the fetch history.</summary>
    public async Task FlushAsync(CancellationToken cancellationToken)
    {
        if (_fresh.Count == _saved)
        {
            return;
        }

        var batch = _fresh.Skip(_saved).Select(item => item.Job).ToArray();
        await _write(batch, cancellationToken);
        _saved = _fresh.Count;
        _progress.Saved = _saved;

        // Saved rows can no longer be swapped for a better title, so later jobs from these companies are skipped.
        _savedCompanies.UnionWith(_freshByCompany.Keys);
        _freshByCompany.Clear();

        var keys = batch
            .SelectMany(JobKeys)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        await _remember(keys, cancellationToken);
        _history.UnionWith(keys);
    }
}
