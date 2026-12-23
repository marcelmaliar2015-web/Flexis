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
    DashboardAiSpendDto? AiSpend);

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
        return new DashboardSummaryDto(
            profileId,
            timeZone,
            dayStart,
            weekStart,
            financial ? await FinancialAsync(groupId, dayStart, weekStart, profileId, cancellationToken) : null,
            timeToApply ? await TimeToApplyAsync(groupId, dayStart, weekStart, profileId, cancellationToken) : null,
            aiSpend ? await AiSpendAsync(groupId, dayStart, weekStart, profileId, cancellationToken) : null);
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

    private async Task<DashboardTimeToApplyDto> TimeToApplyAsync(Guid groupId, DateTimeOffset dayStart, DateTimeOffset weekStart, Guid? profileId, CancellationToken cancellationToken)
    {
        var snapshot = await _jobs.LoadAsync(groupId, cancellationToken);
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
