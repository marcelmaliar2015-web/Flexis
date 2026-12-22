namespace Flexis.Domain.Automation;

/// <summary>
/// Schedule for one pipeline row: every N hours, copy new source rows onto the profile main tab (Update)
/// and optionally queue resume generation for rows that have no resume yet.
/// </summary>
public sealed class PipelineAutomation
{
    public const int DefaultIntervalHours = 6;
    public static readonly int[] AllowedIntervalHours = [1, 2, 3, 4, 6, 8, 12, 24];

    private PipelineAutomation()
    {
        LastStatus = string.Empty;
        LastMessage = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid PipelineEntryId { get; private set; }

    public bool Enabled { get; private set; }

    public int IntervalHours { get; private set; }

    public bool GenerateResumes { get; private set; }

    public DateTimeOffset? NextRunAt { get; private set; }

    public DateTimeOffset? LastRunAt { get; private set; }

    /// <summary><c>ok</c>, <c>warning</c>, or <c>failed</c>; empty before the first run.</summary>
    public string LastStatus { get; private set; }

    public string LastMessage { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static PipelineAutomation Create(Guid userId, Guid pipelineEntryId)
    {
        var now = DateTimeOffset.UtcNow;
        return new PipelineAutomation
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            PipelineEntryId = pipelineEntryId,
            IntervalHours = DefaultIntervalHours,
            GenerateResumes = true,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public static bool IsAllowedInterval(int hours) => AllowedIntervalHours.Contains(hours);

    /// <summary>Turning on, or changing the interval, starts the countdown from now.</summary>
    public void Configure(bool enabled, int intervalHours, bool generateResumes, DateTimeOffset now)
    {
        var interval = IsAllowedInterval(intervalHours) ? intervalHours : DefaultIntervalHours;
        var restart = enabled && (!Enabled || interval != IntervalHours || NextRunAt is null);
        Enabled = enabled;
        IntervalHours = interval;
        GenerateResumes = generateResumes;
        if (!enabled)
        {
            NextRunAt = null;
        }
        else if (restart)
        {
            NextRunAt = now.AddHours(interval);
        }

        UpdatedAt = now;
    }

    public void RecordRun(DateTimeOffset at, string status, string message)
    {
        LastRunAt = at;
        LastStatus = status;
        LastMessage = message.Length > 2000 ? message[..2000] : message;
        if (Enabled)
        {
            NextRunAt = at.AddHours(IntervalHours);
        }

        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public bool IsDue(DateTimeOffset now) => Enabled && NextRunAt is { } next && next <= now;
}
