namespace Flexis.Domain.JobApplication;

/// <summary>
/// The user's jobright.ai account for the jobright fetch engine: the saved browser session (encrypted), the
/// jobright-side filter the Recommended feed follows, and the newest-first scan bookmark. Where jobs go, the
/// schedule and the filters live on the fetch feed that uses the jobright engine (ADR 064).
/// </summary>
public sealed class JobrightConnection
{
    private JobrightConnection()
    {
        SessionProtected = string.Empty;
        SessionState = JobrightSessionState.None;
        FilterName = string.Empty;
        FilterFingerprint = string.Empty;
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

    /// <summary>
    /// Newest-first scan bookmark: the job at the top of the feed in the last run, how many feed positions below
    /// it were checked, and whether that scan reached the end. Used only without a Posted within window.
    /// </summary>
    public string ScanAnchorJobId { get; private set; }

    public int ScanAnchorDepth { get; private set; }

    public bool ScanComplete { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public bool HasSession => SessionProtected.Length > 0;

    public bool IsConnected => HasSession && SessionState == JobrightSessionState.Connected;

    public static JobrightConnection Create(Guid userId)
    {
        var now = DateTimeOffset.UtcNow;
        return new JobrightConnection
        {
            Id = Guid.NewGuid(),
            UserId = userId,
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

    public void SetScanAnchor(string jobId, int depth, bool complete)
    {
        ScanAnchorJobId = jobId;
        ScanAnchorDepth = Math.Max(0, depth);
        ScanComplete = complete && jobId.Length > 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void ClearScanAnchor() => SetScanAnchor(string.Empty, 0, false);
}

public enum JobrightSessionState
{
    None = 0,
    Connected = 1,
    Expired = 2
}
