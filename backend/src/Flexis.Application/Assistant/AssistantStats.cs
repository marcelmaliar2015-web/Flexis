using System.Globalization;

namespace Flexis.Application.Assistant;

/// <summary>
/// Counts for "how many" questions, computed like the Statistics page: an application is the first "Applied" status
/// event of a job, interviews are interview records held in the period (cancelled ones don't count), added jobs use
/// the time the job got its ID.
/// </summary>
public static class AssistantStats
{
    public static AssistantStatsDto Compute(
        AssistantJobSnapshot snapshot,
        string period,
        string metric,
        string groupBy,
        TimeZoneInfo zone,
        DateTimeOffset now)
    {
        var (from, to) = Range(period, zone, now, snapshot);
        var items = Items(snapshot, metric)
            .Where(item => item.At >= from && item.At < to)
            .ToList();
        var profileNames = snapshot.Jobs
            .Where(job => job.ProfileId is not null)
            .GroupBy(job => job.ProfileId!.Value)
            .ToDictionary(group => group.Key, group => group.First().ProfileName);

        IEnumerable<AssistantStatsBucketDto> buckets = groupBy switch
        {
            "status" => items
                .GroupBy(item => item.Status.Length > 0 ? item.Status : "Unknown", StringComparer.OrdinalIgnoreCase)
                .Select(group => new AssistantStatsBucketDto(group.Key.ToLowerInvariant(), group.Key, group.Count()))
                .OrderByDescending(bucket => bucket.Count),
            "profile" => items
                .GroupBy(item => item.ProfileId)
                .Select(group => new AssistantStatsBucketDto(
                    group.Key.ToString(),
                    profileNames.GetValueOrDefault(group.Key) is { Length: > 0 } name ? name : "Unknown profile",
                    group.Count()))
                .OrderByDescending(bucket => bucket.Count),
            "day" => Days(from, to, zone).Select(day => new AssistantStatsBucketDto(
                day.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                day.ToString("ddd MMM d", CultureInfo.InvariantCulture),
                items.Count(item => Local(item.At, zone).Date == day))),
            "week" => items
                .GroupBy(item => WeekStart(Local(item.At, zone).Date))
                .OrderBy(group => group.Key)
                .Select(group => new AssistantStatsBucketDto(
                    group.Key.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    "Week of " + group.Key.ToString("MMM d", CultureInfo.InvariantCulture),
                    group.Count())),
            _ => []
        };

        // Day breakdowns over long ranges would flood the model and the chart.
        var list = buckets.ToList();
        if (groupBy == "day" && list.Count > 62)
        {
            list = list.TakeLast(62).ToList();
        }

        return new AssistantStatsDto(metric, period, groupBy, from, to, items.Count, list.Take(100).ToList());
    }

    public static string Title(string metric, string period)
    {
        var what = metric switch
        {
            "interviews" => "Interviews",
            "added" => "Jobs added",
            "status_changes" => "Status changes",
            _ => "Applications"
        };
        var when = period switch
        {
            "today" => "today",
            "yesterday" => "yesterday",
            "this_week" => "this week",
            "last_week" => "last week",
            "7d" => "last 7 days",
            "30d" => "last 30 days",
            "90d" => "last 90 days",
            "this_month" => "this month",
            "last_month" => "last month",
            "this_year" => "this year",
            _ => "all time"
        };
        return $"{what} · {when}";
    }

    private sealed record Item(Guid ProfileId, string Status, DateTimeOffset At);

    private static IEnumerable<Item> Items(AssistantJobSnapshot snapshot, string metric)
    {
        switch (metric)
        {
            case "interviews":
                return snapshot.Interviews
                    .Where(item => !item.Status.Equals("Cancelled", StringComparison.OrdinalIgnoreCase))
                    .Select(item => new Item(item.ProfileId, "Interview", item.HeldAt));
            case "added":
                return snapshot.Jobs
                    .Where(job => job.ProfileId is not null && job.AddedAt is not null && job.SourceKind != "search-base")
                    .GroupBy(job => (job.ProfileId, job.ListingKey))
                    .Select(group => group.First())
                    .Select(job => new Item(job.ProfileId!.Value, job.Status, job.AddedAt!.Value));
            case "status_changes":
                return snapshot.Events.Select(item => new Item(item.ProfileId, item.Status, item.At));
            default:
                return snapshot.Events
                    .Where(item => item.Status.Equals("Applied", StringComparison.OrdinalIgnoreCase))
                    .GroupBy(item => (item.ProfileId, item.ListingKey))
                    .Select(group => group.MinBy(item => item.At)!)
                    .Select(item => new Item(item.ProfileId, item.Status, item.At));
        }
    }

    public static (DateTimeOffset From, DateTimeOffset To) Range(
        string period,
        TimeZoneInfo zone,
        DateTimeOffset now,
        AssistantJobSnapshot? snapshot = null)
    {
        var today = Local(now, zone).Date;
        var weekStart = WeekStart(today);
        var monthStart = new DateTime(today.Year, today.Month, 1);
        var end = Utc(today.AddDays(1), zone);
        return period switch
        {
            "today" => (Utc(today, zone), end),
            "yesterday" => (Utc(today.AddDays(-1), zone), Utc(today, zone)),
            "this_week" => (Utc(weekStart, zone), end),
            "last_week" => (Utc(weekStart.AddDays(-7), zone), Utc(weekStart, zone)),
            "7d" => (Utc(today.AddDays(-6), zone), end),
            "30d" => (Utc(today.AddDays(-29), zone), end),
            "90d" => (Utc(today.AddDays(-89), zone), end),
            "this_month" => (Utc(monthStart, zone), end),
            "last_month" => (Utc(monthStart.AddMonths(-1), zone), Utc(monthStart, zone)),
            "this_year" => (Utc(new DateTime(today.Year, 1, 1), zone), end),
            _ => (Earliest(snapshot) ?? Utc(today.AddYears(-1), zone), end)
        };
    }

    private static DateTimeOffset? Earliest(AssistantJobSnapshot? snapshot)
    {
        if (snapshot is null)
        {
            return null;
        }

        var times = snapshot.Events.Select(item => item.At)
            .Concat(snapshot.Jobs.Where(job => job.AddedAt is not null).Select(job => job.AddedAt!.Value))
            .Concat(snapshot.Interviews.Select(item => item.HeldAt))
            .ToList();
        return times.Count == 0 ? null : times.Min();
    }

    private static IEnumerable<DateTime> Days(DateTimeOffset from, DateTimeOffset to, TimeZoneInfo zone)
    {
        var first = Local(from, zone).Date;
        var last = Local(to.AddTicks(-1), zone).Date;
        for (var day = first; day <= last; day = day.AddDays(1))
        {
            yield return day;
        }
    }

    /// <summary>Weeks start on Monday.</summary>
    private static DateTime WeekStart(DateTime day) => day.AddDays(-(((int)day.DayOfWeek + 6) % 7));

    private static DateTimeOffset Local(DateTimeOffset at, TimeZoneInfo zone) => TimeZoneInfo.ConvertTime(at, zone);

    private static DateTimeOffset Utc(DateTime local, TimeZoneInfo zone) =>
        new(TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local, DateTimeKind.Unspecified), zone), TimeSpan.Zero);
}
