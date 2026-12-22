using Flexis.Domain.Ai;

namespace Flexis.Application.Ai;

public static class AiUsageFeatures
{
    public const string MailCheck = "mail-check";
    public const string Resume = "resume";
}

/// <summary>Everything needed to record one AI request. The key name is looked up from <see cref="ApiKeyId"/>.</summary>
public sealed record AiUsageRecord(
    Guid UserId,
    Guid? ApiKeyId,
    AiProvider Provider,
    string Model,
    string Feature,
    string Purpose,
    Guid? ProfileId,
    string ProfileName,
    string Subject,
    int InputTokens,
    int OutputTokens);

public sealed record AiUsageTotalsDto(decimal CostUsd, int Calls, long InputTokens, long OutputTokens);

public sealed record AiUsageGroupDto(
    string Key,
    string Label,
    string? Detail,
    decimal CostUsd,
    int Calls,
    long InputTokens,
    long OutputTokens,
    DateTimeOffset? LastAt);

public sealed record AiUsageBucketDto(
    string Start,
    decimal CostUsd,
    int Calls,
    long InputTokens,
    long OutputTokens,
    IReadOnlyDictionary<string, decimal> CostByFeature);

public sealed record AiUsageKeyOptionDto(string Id, string Name, string Provider, bool Deleted);

/// <param name="Granularity"><c>hour</c>, <c>day</c> or <c>month</c>.</param>
public sealed record AiUsageSummaryDto(
    DateTimeOffset? From,
    DateTimeOffset To,
    string Granularity,
    string TimeZone,
    AiUsageTotalsDto Range,
    AiUsageTotalsDto Today,
    AiUsageTotalsDto ThisMonth,
    AiUsageTotalsDto AllTime,
    DateTimeOffset? FirstAt,
    IReadOnlyList<AiUsageGroupDto> ByKey,
    IReadOnlyList<AiUsageGroupDto> ByPurpose,
    IReadOnlyList<AiUsageGroupDto> ByModel,
    IReadOnlyList<AiUsageGroupDto> ByProfile,
    IReadOnlyList<AiUsageBucketDto> Series,
    IReadOnlyList<AiUsageKeyOptionDto> Keys);

public sealed record AiUsageEventDto(
    Guid Id,
    DateTimeOffset OccurredAt,
    string? ApiKeyId,
    string ApiKeyName,
    string Provider,
    string Model,
    string Feature,
    string Purpose,
    string ProfileName,
    string Subject,
    int Calls,
    int InputTokens,
    int OutputTokens,
    decimal CostUsd,
    bool Imported);

public sealed record AiUsageEventPageDto(
    IReadOnlyList<AiUsageEventDto> Items,
    int Page,
    int PageSize,
    int TotalCount,
    int TotalPages,
    AiUsageTotalsDto Totals);

/// <summary>Filters shared by the summary and the log. A null key id with <see cref="NoKey"/> means "no key recorded".</summary>
public sealed record AiUsageFilter(
    DateTimeOffset? From,
    DateTimeOffset? To,
    Guid? ApiKeyId,
    bool NoKey,
    string? Feature,
    string? Purpose,
    string? Model,
    Guid? ProfileId,
    string? Query);

/// <summary>Row shape used for aggregation (no subject text).</summary>
public sealed record AiUsageSlim(
    DateTimeOffset OccurredAt,
    Guid? ApiKeyId,
    string ApiKeyName,
    string Provider,
    string Model,
    string Feature,
    string Purpose,
    Guid? ProfileId,
    string ProfileName,
    int Calls,
    int InputTokens,
    int OutputTokens,
    decimal CostUsd);

public interface IAiUsageRepository
{
    Task AddAsync(AiUsageEvent item, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<AiUsageSlim>> ListSlimAsync(Guid userId, AiUsageFilter filter, CancellationToken cancellationToken);

    /// <summary>Totals since <paramref name="since"/> (all time when null) with the filter's non-date conditions.</summary>
    Task<AiUsageTotalsDto> TotalsAsync(Guid userId, AiUsageFilter filter, DateTimeOffset? since, CancellationToken cancellationToken);

    /// <summary>Estimated spend per key since a time.</summary>
    Task<IReadOnlyDictionary<Guid, decimal>> SpendByKeySinceAsync(Guid userId, DateTimeOffset since, CancellationToken cancellationToken);

    Task<DateTimeOffset?> FirstAtAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<(Guid? Id, string Name, string Provider)>> ListKeysUsedAsync(Guid userId, CancellationToken cancellationToken);

    Task<(IReadOnlyList<AiUsageEvent> Items, int Total, AiUsageTotalsDto Totals)> PageAsync(
        Guid userId,
        AiUsageFilter filter,
        int page,
        int pageSize,
        CancellationToken cancellationToken);
}
