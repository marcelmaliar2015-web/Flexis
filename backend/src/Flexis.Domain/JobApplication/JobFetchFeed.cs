namespace Flexis.Domain.JobApplication;

/// <summary>
/// One automated job feed: where new jobs go (source sheet · location tab), which search preset filters them,
/// which engines read them (ordered JSON list), how many one run may add, the schedule, and the last outcome.
/// </summary>
public sealed class JobFetchFeed
{
    public const int MinNewJobs = 1;
    public const int MaxNewJobsLimit = 500;
    public const int DefaultNewJobs = 50;
    public const int MaxNameLength = 100;
    public static readonly int[] AllowedIntervalHours = [0, 1, 2, 3, 4, 6, 8, 12, 24];

    private JobFetchFeed()
    {
        Name = string.Empty;
        LocationName = string.Empty;
        EnginesJson = "[]";
        LastRunStatus = string.Empty;
        LastRunMessage = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Name { get; private set; }

    /// <summary>Off = never scheduled (Run now and Preview still work).</summary>
    public bool Enabled { get; private set; }

    public Guid? SourceId { get; private set; }

    public int? LocationSheetId { get; private set; }

    public string LocationName { get; private set; }

    public Guid PresetId { get; private set; }

    /// <summary>Ordered engine list with per-engine options, as JSON (owned by the application layer).</summary>
    public string EnginesJson { get; private set; }

    public int MaxNewJobs { get; private set; }

    /// <summary>When a run adds fewer than <see cref="MaxNewJobs"/>, the shortfall carries to the next run.</summary>
    public bool CatchUpShortfall { get; private set; }

    public int CarryOverJobs { get; private set; }

    public const int MaxCompanyLookups = 30;

    /// <summary>After a run, add the Greenhouse / Lever / Ashby companies of its accepted jobs to the company directory.</summary>
    public bool LearnCompanies { get; private set; }

    /// <summary>
    /// Himalayas: how many of its companies (with jobs this feed's preset wants) to look up on Greenhouse, Lever and
    /// Ashby per run, adding the boards found to the company directory. 0 = off.
    /// </summary>
    public int CompanyLookups { get; private set; }

    /// <summary>0 = no schedule.</summary>
    public int IntervalHours { get; private set; }

    public DateTimeOffset? LastRunAt { get; private set; }

    public string LastRunStatus { get; private set; }

    public string LastRunMessage { get; private set; }

    public int LastRead { get; private set; }

    public int LastAdded { get; private set; }

    public int LastSkipped { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public bool HasTarget => SourceId is not null && LocationSheetId is not null;

    public static JobFetchFeed Create(Guid userId, string name, Guid presetId)
    {
        var now = DateTimeOffset.UtcNow;
        return new JobFetchFeed
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = name,
            PresetId = presetId,
            MaxNewJobs = DefaultNewJobs,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public void Configure(
        string name,
        bool enabled,
        Guid sourceId,
        int locationSheetId,
        string locationName,
        Guid presetId,
        string enginesJson,
        int maxNewJobs,
        bool catchUpShortfall,
        int intervalHours)
    {
        Name = name;
        Enabled = enabled;
        SourceId = sourceId;
        LocationSheetId = locationSheetId;
        LocationName = locationName;
        PresetId = presetId;
        EnginesJson = enginesJson;
        MaxNewJobs = Math.Clamp(maxNewJobs, MinNewJobs, MaxNewJobsLimit);
        CatchUpShortfall = catchUpShortfall;
        IntervalHours = AllowedIntervalHours.Contains(intervalHours) ? intervalHours : 0;
        if (!catchUpShortfall)
        {
            CarryOverJobs = 0;
        }

        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void SetCompanyDiscovery(bool learnCompanies, int companyLookups)
    {
        LearnCompanies = learnCompanies;
        CompanyLookups = Math.Clamp(companyLookups, 0, MaxCompanyLookups);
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
        LastRunMessage = message.Length > 2000 ? message[..2000] : message;
        LastRead = read;
        LastAdded = added;
        LastSkipped = skipped;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    /// <summary>How many new jobs the next run may add.</summary>
    public int RunTarget() => CatchUpShortfall ? MaxNewJobs + Math.Clamp(CarryOverJobs, 0, MaxNewJobs) : MaxNewJobs;

    /// <summary>The shortfall of a run carries to the next one (catch-up on), at most one normal run.</summary>
    public void SettleCarryOver(int target, int added)
    {
        CarryOverJobs = CatchUpShortfall ? Math.Clamp(target - added, 0, MaxNewJobs) : 0;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public DateTimeOffset? NextRunAt() =>
        Enabled && IntervalHours > 0 && HasTarget
            ? LastRunAt?.AddHours(IntervalHours) ?? DateTimeOffset.UtcNow
            : null;

    public bool IsDue(DateTimeOffset now) => NextRunAt() is { } next && next <= now;
}
