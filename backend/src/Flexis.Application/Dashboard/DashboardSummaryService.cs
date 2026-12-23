using Flexis.Application.Ai;
using Flexis.Application.Assistant;
using Flexis.Application.JobApplication;

namespace Flexis.Application.Dashboard;

/// <summary>An amount for one period, with what it is made of.</summary>
public sealed record DashboardMoneyDto(decimal Amount, int Applied, int Interviews);

public sealed record DashboardFinancialDto(
    DashboardMoneyDto Today,
    DashboardMoneyDto Week,
    DashboardMoneyDto Owed,
    DateTimeOffset? OwedSince,
    decimal PaidTotal,
    int PaidCount,
    DateTimeOffset? LastPaidAt,
    decimal LastPaidAmount);

/// <summary>Average and median time from a job being added to the sheet to its first "Applied", for jobs applied
/// in the period. Null minutes when none.</summary>
public sealed record DashboardDurationDto(double? AverageMinutes, double? MedianMinutes, int Count);

public sealed record DashboardTimeToApplyDto(DashboardDurationDto Today, DashboardDurationDto Week, DashboardDurationDto All);

/// <summary>Jobs added to the profile sheets and jobs marked Applied in a period (each job counted once).</summary>
public sealed record DashboardPaceCountsDto(int Added, int Applied);

public sealed record DashboardPaceDayDto(DateTimeOffset Start, int Added, int Applied);

/// <summary>One thing that happened: kind "added" | "applied" | "interview".</summary>
public sealed record DashboardActivityEventDto(string Kind, DateTimeOffset At, Guid ProfileId, string Company, string Position);

/// <summary>
/// Added and applied, from what Flexis recorded (job IDs and status history), in the group's days, so they agree
/// with the money figures. Week = since Monday. Days = the last 14 days, oldest first. Events = the last 31 days.
/// </summary>
public sealed record DashboardPaceDto(
    DashboardPaceCountsDto Today,
    DashboardPaceCountsDto Yesterday,
    DashboardPaceCountsDto Week,
    IReadOnlyList<DashboardPaceDayDto> Days,
    IReadOnlyList<DashboardActivityEventDto> Events);

public sealed record DashboardSpendDto(decimal CostUsd, int Calls);

public sealed record DashboardAiSpendDto(DashboardSpendDto Today, DashboardSpendDto Week, DashboardSpendDto All);

/// <summary>Dashboard figures. A section is null when the member may not see its source. ProfileId: the profile the
/// figures are for (null = all profiles). Owed and paid are always for the whole group (invoices cover the group).</summary>
public sealed record DashboardSummaryDto(
    Guid? ProfileId,
    string TimeZone,
    DateTimeOffset DayStart,
    DateTimeOffset WeekStart,
    DashboardFinancialDto? Financial,
    DashboardTimeToApplyDto? TimeToApply,
    DashboardAiSpendDto? AiSpend,
    DashboardPaceDto? Pace);

public sealed class DashboardSummaryService
{
    private static readonly AiUsageFilter AllUsage = new(null, null, null, false, null, null, null, null, null);

    private readonly AiDailyLimitService _days;
    private readonly JobFinancialService _financial;
    private readonly JobFinancialInvoiceService _invoices;
    private readonly IAssistantJobSource _jobs;
    private readonly IAiUsageRepository _usage;

    public DashboardSummaryService(
        AiDailyLimitService days,
        JobFinancialService financial,
        JobFinancialInvoiceService invoices,
        IAssistantJobSource jobs,
        IAiUsageRepository usage)
    {
        _days = days;
        _financial = financial;
        _invoices = invoices;
        _jobs = jobs;
        _usage = usage;
    }

    public async Task<DashboardSummaryDto> GetAsync(
        Guid groupId,
        bool financial,
        bool timeToApply,
        bool aiSpend,
        CancellationToken cancellationToken,
        Guid? profileId = null)
    {
        var (dayStart, timeZone) = await _days.TodayAsync(groupId, cancellationToken);
        var weekStart = WeekStart(dayStart, timeZone);
        var snapshot = timeToApply ? await _jobs.LoadAsync(groupId, cancellationToken) : null;
        return new DashboardSummaryDto(
            profileId,
            timeZone,
            dayStart,
            weekStart,
            financial ? await FinancialAsync(groupId, dayStart, weekStart, profileId, cancellationToken) : null,
            snapshot is null ? null : TimeToApply(snapshot, dayStart, weekStart, profileId),
            aiSpend ? await AiSpendAsync(groupId, dayStart, weekStart, profileId, cancellationToken) : null,
            snapshot is null ? null : Pace(snapshot, dayStart, weekStart, timeZone, profileId, DateTimeOffset.UtcNow));
    }

    /// <summary>Monday 00:00 of the current week in the group's zone.</summary>
    public static DateTimeOffset WeekStart(DateTimeOffset dayStart, string timeZone)
    {
        var zone = FindZone(timeZone);
        var localToday = TimeZoneInfo.ConvertTime(dayStart, zone).Date;
        var monday = localToday.AddDays(-(((int)localToday.DayOfWeek + 6) % 7));
        var utc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(monday, DateTimeKind.Unspecified), zone);
        return new DateTimeOffset(utc, TimeSpan.Zero);
    }

    private async Task<DashboardFinancialDto> FinancialAsync(Guid groupId, DateTimeOffset dayStart, DateTimeOffset weekStart, Guid? profileId, CancellationToken cancellationToken)
    {
        var today = await _financial.EarnedSinceAsync(groupId, dayStart, cancellationToken, profileId);
        var week = await _financial.EarnedSinceAsync(groupId, weekStart, cancellationToken, profileId);
        var draft = await _invoices.GetDraftAsync(groupId, cancellationToken);
        return new DashboardFinancialDto(
            new DashboardMoneyDto(today.Amount, today.Applied, today.Interviews),
            new DashboardMoneyDto(week.Amount, week.Applied, week.Interviews),
            new DashboardMoneyDto(draft.Total, draft.Applied, draft.Interviews),
            draft.PeriodStart,
            draft.PaidTotal,
            draft.PaidCount,
            draft.LastPaidAt,
            draft.LastPaidAmount);
    }

    /// <summary>
    /// Added = a job got its Flexis job ID on a profile sheet (main or archive tab) in the period. Applied = the job's
    /// Status was set to Applied in the period (once per job, as for the money figures).
    /// </summary>
    public static DashboardPaceDto Pace(
        AssistantJobSnapshot snapshot,
        DateTimeOffset dayStart,
        DateTimeOffset weekStart,
        string timeZone,
        Guid? profileId,
        DateTimeOffset now)
    {
        bool Wanted(Guid? profile) => profile is not null && (profileId is null || profile == profileId);

        var jobs = new Dictionary<(Guid, string), AssistantJobRecord>();
        foreach (var job in snapshot.Jobs)
        {
            if (Wanted(job.ProfileId) && job.SourceKind is "profile" or "archive")
            {
                var key = (job.ProfileId!.Value, job.ListingKey);
                // Main tab wins over archive for names; the added time is the same (one job ID per profile and job).
                if (!jobs.ContainsKey(key) || job.SourceKind == "profile")
                {
                    jobs[key] = job;
                }
            }
        }

        var added = jobs
            .Where(item => item.Value.AddedAt is not null)
            .Select(item => (Key: item.Key, At: item.Value.AddedAt!.Value))
            .ToArray();
        var applied = snapshot.Events
            .Where(item => Wanted(item.ProfileId) && item.Status.Equals("Applied", StringComparison.OrdinalIgnoreCase))
            .Select(item => (Key: (item.ProfileId, item.ListingKey), item.At))
            .ToArray();

        DashboardPaceCountsDto Count(DateTimeOffset from, DateTimeOffset to) => new(
            added.Count(item => item.At >= from && item.At < to),
            applied.Where(item => item.At >= from && item.At < to).Select(item => item.Key).Distinct().Count());

        var zone = FindZone(timeZone);
        var localToday = TimeZoneInfo.ConvertTime(dayStart, zone).Date;
        DateTimeOffset LocalDayStart(int daysAgo) => new(
            TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localToday.AddDays(-daysAgo), DateTimeKind.Unspecified), zone),
            TimeSpan.Zero);

        var end = now.AddSeconds(1);
        var days = Enumerable.Range(0, 14)
            .Select(offset => 13 - offset)
            .Select(daysAgo =>
            {
                var from = LocalDayStart(daysAgo);
                var counts = Count(from, daysAgo == 0 ? end : LocalDayStart(daysAgo - 1));
                return new DashboardPaceDayDto(from, counts.Added, counts.Applied);
            })
            .ToArray();

        // Events of the last 31 days for the timeline: each job's add, each job's Applied (first in the window).
        var since = now.AddDays(-31);
        string Company((Guid, string) key) => jobs.TryGetValue(key, out var job) ? job.CompanyName : string.Empty;
        string Position((Guid, string) key) => jobs.TryGetValue(key, out var job) ? job.Position : string.Empty;
        var events = new List<DashboardActivityEventDto>();
        events.AddRange(added
            .Where(item => item.At >= since)
            .Select(item => new DashboardActivityEventDto("added", item.At, item.Key.Item1, Company(item.Key), Position(item.Key))));
        events.AddRange(applied
            .Where(item => item.At >= since)
            .GroupBy(item => item.Key)
            .Select(group => (group.Key, At: group.Min(item => item.At)))
            .Select(item => new DashboardActivityEventDto("applied", item.At, item.Key.Item1, Company(item.Key), Position(item.Key))));
        events.AddRange(snapshot.Interviews
            .Where(item => Wanted(item.ProfileId)
                && item.ScheduledAt is { } at && at >= since
                && !item.Status.Equals("Cancelled", StringComparison.OrdinalIgnoreCase))
            .Select(item => new DashboardActivityEventDto(
                "interview",
                item.ScheduledAt!.Value,
                item.ProfileId,
                Company((item.ProfileId, item.ListingKey)) is { Length: > 0 } company ? company : item.Title,
                Position((item.ProfileId, item.ListingKey)))));

        return new DashboardPaceDto(
            Count(dayStart, end),
            Count(LocalDayStart(1), dayStart),
            Count(weekStart, end),
            days,
            events.OrderBy(item => item.At).ToArray());
    }

    private static DashboardTimeToApplyDto TimeToApply(AssistantJobSnapshot snapshot, DateTimeOffset dayStart, DateTimeOffset weekStart, Guid? profileId)
    {
        var samples = TimeToApplySamples(snapshot, profileId);
        return new DashboardTimeToApplyDto(
            Duration(samples.Where(item => item.AppliedAt >= dayStart).Select(item => item.Minutes)),
            Duration(samples.Where(item => item.AppliedAt >= weekStart).Select(item => item.Minutes)),
            Duration(samples.Select(item => item.Minutes)));
    }

    /// <summary>Per job on a profile sheet: its first Applied event and the minutes since it was added.</summary>
    public static IReadOnlyList<(DateTimeOffset AppliedAt, double Minutes)> TimeToApplySamples(AssistantJobSnapshot snapshot, Guid? profileId = null)
    {
        var added = new Dictionary<(Guid, string), DateTimeOffset>();
        foreach (var job in snapshot.Jobs)
        {
            if (job.ProfileId is { } profile && (profileId is null || profile == profileId) && job.AddedAt is { } at && job.SourceKind != "search-base")
            {
                var key = (profile, job.ListingKey);
                if (!added.TryGetValue(key, out var known) || at < known)
                {
                    added[key] = at;
                }
            }
        }

        return snapshot.Events
            .Where(item => item.Status.Equals("Applied", StringComparison.OrdinalIgnoreCase))
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .Select(group => (Key: group.Key, AppliedAt: group.Min(item => item.At)))
            .Where(item => added.ContainsKey(item.Key))
            .Select(item => (item.AppliedAt, Minutes: (item.AppliedAt - added[item.Key]).TotalMinutes))
            .Where(item => item.Minutes >= 0)
            .ToList();
    }

    public static DashboardDurationDto Duration(IEnumerable<double> minutes)
    {
        var sorted = minutes.Order().ToArray();
        if (sorted.Length == 0)
        {
            return new DashboardDurationDto(null, null, 0);
        }

        var middle = sorted.Length / 2;
        var median = sorted.Length % 2 == 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
        return new DashboardDurationDto(Math.Round(sorted.Average(), 1), Math.Round(median, 1), sorted.Length);
    }

    private async Task<DashboardAiSpendDto> AiSpendAsync(Guid groupId, DateTimeOffset dayStart, DateTimeOffset weekStart, Guid? profileId, CancellationToken cancellationToken)
    {
        var filter = profileId is null ? AllUsage : AllUsage with { ProfileId = profileId };
        var today = await _usage.TotalsAsync(groupId, filter, dayStart, cancellationToken);
        var week = await _usage.TotalsAsync(groupId, filter, weekStart, cancellationToken);
        var all = await _usage.TotalsAsync(groupId, filter, null, cancellationToken);
        return new DashboardAiSpendDto(
            new DashboardSpendDto(today.CostUsd, today.Calls),
            new DashboardSpendDto(week.CostUsd, week.Calls),
            new DashboardSpendDto(all.CostUsd, all.Calls));
    }

    private static TimeZoneInfo FindZone(string id)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return TimeZoneInfo.Utc;
        }
    }
}
