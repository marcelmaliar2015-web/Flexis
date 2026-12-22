namespace Flexis.Domain.JobApplication;

/// <summary>
/// The user's jobright.ai fetch engine: the saved browser session (encrypted), which source
/// location tab new jobs are appended to, how many new jobs one run may add, the schedule,
/// and the outcome of the last run.
/// </summary>
public sealed class JobrightConnection
{
    public const int MinNewJobs = 1;
    public const int MaxNewJobsLimit = 500;
    public const int DefaultNewJobs = 50;
    public static readonly int[] AllowedIntervalHours = [0, 1, 2, 3, 4, 6, 8, 12, 24];

    private JobrightConnection()
    {
        SessionProtected = string.Empty;
        SessionState = JobrightSessionState.None;
        LocationName = string.Empty;
        FilterName = string.Empty;
        FilterFingerprint = string.Empty;
        LastRunStatus = string.Empty;
        LastRunMessage = string.Empty;
        FiltersJson = string.Empty;
        ScanAnchorJobId = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string SessionProtected { get; private set; }

    public JobrightSessionState SessionState { get; private set; }

    public DateTimeOffset? SessionCheckedAt { get; private set; }

    /// <summary>Name of the filter that is active on jobright; the Recommended feed follows it.</summary>
    public string FilterName { get; private set; }

    /// <summary>Fingerprint of the active jobright filter's settings seen by the last run ("" = unknown).</summary>
    public string FilterFingerprint { get; private set; }

    public Guid? SourceId { get; private set; }

    public int? LocationSheetId { get; private set; }

    public string LocationName { get; private set; }

    public int MaxNewJobs { get; private set; }

    /// <summary>
    /// Catch-up: how many jobs earlier runs fell short of their target. When catch-up is on, the next run may add
    /// this many on top of <see cref="MaxNewJobs"/>. Never more than one extra run's worth.
    /// </summary>
    public int CarryOverJobs { get; private set; }

    /// <summary>0 means no schedule (Fetch now only).</summary>
    public int IntervalHours { get; private set; }

    public DateTimeOffset? LastRunAt { get; private set; }

    public string LastRunStatus { get; private set; }

    public string LastRunMessage { get; private set; }

    public int LastRead { get; private set; }

    public int LastAdded { get; private set; }

    public int LastSkipped { get; private set; }

    /// <summary>Flexis-side filter settings as JSON ("" = defaults).</summary>
    public string FiltersJson { get; private set; }

    /// <summary>
    /// Newest-first scan bookmark: the job that was at the top of the feed in the last run, how many feed
    /// positions below it were checked, and whether that scan reached the end (age limit or feed end).
    /// The next run uses it to stop at, or jump past, jobs it already checked.
    /// </summary>
    public string ScanAnchorJobId { get; private set; }

    public int ScanAnchorDepth { get; private set; }

    public bool ScanComplete { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public bool HasSession => SessionProtected.Length > 0;

    public bool HasTarget => SourceId is not null && LocationSheetId is not null;

    public static JobrightConnection Create(Guid userId)
    {
        var now = DateTimeOffset.UtcNow;
        return new JobrightConnection
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            MaxNewJobs = DefaultNewJobs,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public void SetSession(string sessionProtected, string filterName)
    {
        SessionProtected = sessionProtected;
        SessionState = JobrightSessionState.Connected;
        SessionCheckedAt = DateTimeOffset.UtcNow;
        FilterName = filterName;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    /// <summary>
    /// Records the active jobright filter. Returns true when it changed since the last run; the caller then
    /// drops the feed bookmark, because the feed is a different list now.
    /// </summary>
    public bool ObserveFilter(string name, string fingerprint)
    {
        if (fingerprint.Length == 0)
        {
            return false;
        }

        var changed = FilterFingerprint.Length > 0 && !string.Equals(FilterFingerprint, fingerprint, StringComparison.Ordinal);
        FilterFingerprint = fingerprint;
        FilterName = name;
        UpdatedAt = DateTimeOffset.UtcNow;
        return changed;
    }

    public void ClearSession()
    {
        SessionProtected = string.Empty;
        SessionState = JobrightSessionState.None;
        SessionCheckedAt = null;
        FilterName = string.Empty;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void MarkSessionChecked(bool valid, string? filterName)
    {
        SessionState = valid ? JobrightSessionState.Connected : JobrightSessionState.Expired;
        SessionCheckedAt = DateTimeOffset.UtcNow;
        if (filterName is not null)
        {
            FilterName = filterName;
        }

        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void Configure(Guid? sourceId, int? locationSheetId, string locationName, int maxNewJobs, int intervalHours)
    {
        SourceId = sourceId;
        LocationSheetId = sourceId is null ? null : locationSheetId;
        LocationName = sourceId is null ? string.Empty : locationName;
        MaxNewJobs = Math.Clamp(maxNewJobs, MinNewJobs, MaxNewJobsLimit);
        IntervalHours = AllowedIntervalHours.Contains(intervalHours) ? intervalHours : 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void SetFilters(string filtersJson)
    {
        FiltersJson = filtersJson;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void RenameLocation(string locationName)
    {
        LocationName = locationName;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void RecordRun(DateTimeOffset at, string status, string message, int read, int added, int skipped)
    {
        LastRunAt = at;
        LastRunStatus = status;
        LastRunMessage = message;
        LastRead = read;
        LastAdded = added;
        LastSkipped = skipped;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    /// <summary>How many new jobs the next run may add.</summary>
    public int RunTarget(bool catchUp)
    {
        return catchUp ? MaxNewJobs + Math.Clamp(CarryOverJobs, 0, MaxNewJobs) : MaxNewJobs;
    }

    /// <summary>
    /// After a run: whatever it fell short of its target carries over to the next run (catch-up on),
    /// capped at one normal run. With catch-up off nothing carries.
    /// </summary>
    public void SettleCarryOver(bool catchUp, int target, int added)
    {
        CarryOverJobs = catchUp ? Math.Clamp(target - added, 0, MaxNewJobs) : 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void ClearCarryOver()
    {
        CarryOverJobs = 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void SetScanAnchor(string jobId, int depth, bool complete)
    {
        ScanAnchorJobId = jobId;
        ScanAnchorDepth = Math.Max(0, depth);
        ScanComplete = complete && jobId.Length > 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void ClearScanAnchor()
    {
        SetScanAnchor(string.Empty, 0, false);
    }

    public bool IsDue(DateTimeOffset now)
    {
        return IntervalHours > 0
            && HasSession
            && HasTarget
            && SessionState == JobrightSessionState.Connected
            && (LastRunAt is null || LastRunAt.Value.AddHours(IntervalHours) <= now);
    }
}

public enum JobrightSessionState
{
    None = 0,
    Connected = 1,
    Expired = 2
}
