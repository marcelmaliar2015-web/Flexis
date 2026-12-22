using System.Globalization;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Flexis.Domain.Ai;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.Ai;

/// <summary>Records every AI request and answers the Usage page: totals, breakdowns, a time series and the log.</summary>
public sealed class AiUsageService
{
    private const int MaxBuckets = 24 * 93;

    private readonly IAiUsageRepository _usage;
    private readonly IAiApiKeyRepository _keys;
    private readonly ILogger<AiUsageService> _logger;

    public AiUsageService(IAiUsageRepository usage, IAiApiKeyRepository keys, ILogger<AiUsageService> logger)
    {
        _usage = usage;
        _keys = keys;
        _logger = logger;
    }

    /// <summary>Saves one request. Never throws: usage tracking must not break the feature that used the model.</summary>
    public async Task RecordAsync(AiUsageRecord record, CancellationToken cancellationToken)
    {
        if (record.InputTokens <= 0 && record.OutputTokens <= 0)
        {
            return;
        }

        try
        {
            var keyName = string.Empty;
            if (record.ApiKeyId is { } keyId)
            {
                keyName = (await _keys.GetAsync(record.UserId, keyId, cancellationToken))?.Name ?? string.Empty;
            }

            await _usage.AddAsync(
                AiUsageEvent.Create(
                    record.UserId,
                    DateTimeOffset.UtcNow,
                    record.ApiKeyId,
                    keyName,
                    AiModelDefaults.Slug(record.Provider),
                    record.Model,
                    record.Feature,
                    record.Purpose,
                    record.ProfileId,
                    record.ProfileName,
                    record.Subject,
                    record.InputTokens,
                    record.OutputTokens,
                    OpenAiTokenPricing.EstimateUsd(record.Model, record.InputTokens, record.OutputTokens)),
                cancellationToken);
            await _usage.SaveChangesAsync(cancellationToken);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            _logger.LogWarning(exception, "Could not record AI usage user={UserId} feature={Feature}", record.UserId, record.Feature);
        }
    }

    /// <summary>
    /// Turns a named range into from/to in the user's time zone: today, yesterday, 7d, 30d, 90d, month,
    /// last-month, year, all. Explicit from/to win when given.
    /// </summary>
    public static AiUsageFilter WithRange(AiUsageFilter filter, string? range, string? timeZone)
    {
        if (filter.From is not null || filter.To is not null || string.IsNullOrWhiteSpace(range))
        {
            return filter;
        }

        var zone = ResolveZone(timeZone);
        var now = DateTimeOffset.UtcNow;
        var local = TimeZoneInfo.ConvertTime(now, zone).DateTime;
        var today = local.Date;
        var month = new DateTime(local.Year, local.Month, 1);
        (DateTimeOffset? From, DateTimeOffset? To) span = range switch
        {
            "today" => (ToUtc(today, zone), null),
            "yesterday" => (ToUtc(today.AddDays(-1), zone), ToUtc(today, zone)),
            "24h" => (now.AddHours(-24), null),
            "7d" => (ToUtc(today.AddDays(-6), zone), null),
            "30d" => (ToUtc(today.AddDays(-29), zone), null),
            "90d" => (ToUtc(today.AddDays(-89), zone), null),
            "month" => (ToUtc(month, zone), null),
            "last-month" => (ToUtc(month.AddMonths(-1), zone), ToUtc(month, zone)),
            "year" => (ToUtc(new DateTime(local.Year, 1, 1), zone), null),
            _ => (null, null),
        };
        return filter with { From = span.From, To = span.To };
    }

    public async Task<AiUsageSummaryDto> GetSummaryAsync(
        Guid userId,
        AiUsageFilter filter,
        string? granularity,
        string? timeZone,
        CancellationToken cancellationToken)
    {
        var zone = ResolveZone(timeZone);
        var now = DateTimeOffset.UtcNow;
        var localNow = TimeZoneInfo.ConvertTime(now, zone);
        var todayStart = ToUtc(localNow.Date, zone);
        var monthStart = ToUtc(new DateTime(localNow.Year, localNow.Month, 1), zone);

        var firstAt = await _usage.FirstAtAsync(userId, cancellationToken);
        var rows = await _usage.ListSlimAsync(userId, filter, cancellationToken);
        var to = filter.To ?? now;
        var from = filter.From ?? firstAt;
        var unit = granularity is "hour" or "day" or "month"
            ? granularity
            : from is { } start && to - start <= TimeSpan.FromDays(3) ? "hour"
            : from is { } start2 && to - start2 <= TimeSpan.FromDays(120) ? "day" : "month";

        var keys = (await _keys.ListAsync(userId, cancellationToken))
            .Select(key => new AiUsageKeyOptionDto(key.Id.ToString(), key.Name, AiModelDefaults.Slug(key.Provider), false))
            .ToList();
        foreach (var (id, name, provider) in await _usage.ListKeysUsedAsync(userId, cancellationToken))
        {
            var idText = id?.ToString() ?? "none";
            if (keys.All(key => key.Id != idText))
            {
                keys.Add(new AiUsageKeyOptionDto(
                    idText,
                    id is null ? "No key recorded" : name.Length > 0 ? name : "Deleted key",
                    provider,
                    true));
            }
        }

        return new AiUsageSummaryDto(
            filter.From,
            to,
            unit,
            zone.Id,
            Totals(rows),
            await _usage.TotalsAsync(userId, filter, todayStart, cancellationToken),
            await _usage.TotalsAsync(userId, filter, monthStart, cancellationToken),
            await _usage.TotalsAsync(userId, filter, null, cancellationToken),
            firstAt,
            Group(rows, row => row.ApiKeyId?.ToString() ?? "none",
                row => row.ApiKeyId is null ? "No key recorded" : row.ApiKeyName.Length > 0 ? row.ApiKeyName : "Deleted key",
                row => ProviderName(row.Provider)),
            Group(rows, row => $"{row.Feature}|{row.Purpose}", row => row.Purpose, row => FeatureName(row.Feature)),
            Group(rows, row => row.Model, row => row.Model.Length > 0 ? row.Model : "Unknown model", row => ProviderName(row.Provider)),
            Group(rows.Where(row => row.ProfileId is not null || row.ProfileName.Length > 0).ToArray(),
                row => row.ProfileId?.ToString() ?? row.ProfileName,
                row => row.ProfileName.Length > 0 ? row.ProfileName : "Deleted profile",
                _ => null),
            from is { } seriesFrom ? Series(rows, seriesFrom, to, unit, zone) : [],
            keys);
    }

    public async Task<AiUsageEventPageDto> GetEventsAsync(
        Guid userId,
        AiUsageFilter filter,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 10, 200);
        var (items, total, totals) = await _usage.PageAsync(userId, filter, page, pageSize, cancellationToken);
        return new AiUsageEventPageDto(
            items.Select(item => new AiUsageEventDto(
                    item.Id,
                    item.OccurredAt,
                    item.ApiKeyId?.ToString(),
                    item.ApiKeyId is null ? "No key recorded" : item.ApiKeyName.Length > 0 ? item.ApiKeyName : "Deleted key",
                    item.Provider,
                    item.Model,
                    item.Feature,
                    item.Purpose,
                    item.ProfileName,
                    item.Subject,
                    item.Calls,
                    item.InputTokens,
                    item.OutputTokens,
                    item.CostUsd,
                    item.Imported))
                .ToArray(),
            page,
            pageSize,
            total,
            Math.Max(1, (int)Math.Ceiling(total / (double)pageSize)),
            totals);
    }

    private static AiUsageTotalsDto Totals(IReadOnlyCollection<AiUsageSlim> rows) => new(
        rows.Sum(row => row.CostUsd),
        rows.Sum(row => row.Calls),
        rows.Sum(row => (long)row.InputTokens),
        rows.Sum(row => (long)row.OutputTokens));

    private static IReadOnlyList<AiUsageGroupDto> Group(
        IReadOnlyCollection<AiUsageSlim> rows,
        Func<AiUsageSlim, string> key,
        Func<AiUsageSlim, string> label,
        Func<AiUsageSlim, string?> detail)
    {
        return rows
            .GroupBy(key)
            .Select(group =>
            {
                var latest = group.MaxBy(row => row.OccurredAt)!;
                return new AiUsageGroupDto(
                    group.Key,
                    label(latest),
                    detail(latest),
                    group.Sum(row => row.CostUsd),
                    group.Sum(row => row.Calls),
                    group.Sum(row => (long)row.InputTokens),
                    group.Sum(row => (long)row.OutputTokens),
                    latest.OccurredAt);
            })
            .OrderByDescending(group => group.CostUsd)
            .ThenByDescending(group => group.Calls)
            .ToArray();
    }

    private static IReadOnlyList<AiUsageBucketDto> Series(
        IReadOnlyCollection<AiUsageSlim> rows,
        DateTimeOffset from,
        DateTimeOffset to,
        string unit,
        TimeZoneInfo zone)
    {
        DateTime Floor(DateTimeOffset at)
        {
            var local = TimeZoneInfo.ConvertTime(at, zone).DateTime;
            return unit switch
            {
                "hour" => new DateTime(local.Year, local.Month, local.Day, local.Hour, 0, 0),
                "day" => local.Date,
                _ => new DateTime(local.Year, local.Month, 1),
            };
        }

        DateTime Next(DateTime start) => unit switch
        {
            "hour" => start.AddHours(1),
            "day" => start.AddDays(1),
            _ => start.AddMonths(1),
        };

        var grouped = rows
            .GroupBy(row => Floor(row.OccurredAt))
            .ToDictionary(group => group.Key, group => group.ToArray());
        var buckets = new List<AiUsageBucketDto>();
        var last = Floor(to);
        for (var start = Floor(from); start <= last && buckets.Count < MaxBuckets; start = Next(start))
        {
            var items = grouped.GetValueOrDefault(start) ?? [];
            buckets.Add(new AiUsageBucketDto(
                start.ToString("yyyy-MM-dd'T'HH:mm", CultureInfo.InvariantCulture),
                items.Sum(row => row.CostUsd),
                items.Sum(row => row.Calls),
                items.Sum(row => (long)row.InputTokens),
                items.Sum(row => (long)row.OutputTokens),
                items.GroupBy(row => row.Feature).ToDictionary(group => group.Key, group => group.Sum(row => row.CostUsd))));
        }

        return buckets;
    }

    private static string FeatureName(string feature) => feature switch
    {
        AiUsageFeatures.MailCheck => "Mail Check",
        AiUsageFeatures.Resume => "Resume generation",
        _ => feature,
    };

    private static string ProviderName(string provider) => provider switch
    {
        "anthropic" => "Claude",
        "openai" => "OpenAI",
        _ => provider,
    };

    private static TimeZoneInfo ResolveZone(string? id)
    {
        if (!string.IsNullOrWhiteSpace(id))
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }

    private static DateTimeOffset ToUtc(DateTime local, TimeZoneInfo zone)
    {
        var unspecified = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(unspecified, zone), TimeSpan.Zero);
    }
}
