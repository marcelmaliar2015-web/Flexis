using Flexis.Application.Common;

namespace Flexis.Application.Ai;

/// <summary>Today's spend on one key against its daily limit. "Today" is midnight to midnight in the user's time zone.</summary>
public sealed record AiDailyLimitStatus(
    Guid ApiKeyId,
    string KeyName,
    bool Enabled,
    decimal LimitUsd,
    decimal SpentTodayUsd,
    string TimeZone)
{
    public bool Reached => Enabled && SpentTodayUsd >= LimitUsd;

    public string Message =>
        $"Daily limit reached on API key \"{KeyName}\": ${SpentTodayUsd:0.00} of ${LimitUsd:0.00} spent today. "
        + "Flexis stops using this key until midnight; raise or turn off the limit on Settings → API keys to continue now.";
}

/// <summary>Checks per-key daily spend limits before Flexis sends an AI request.</summary>
public sealed class AiDailyLimitService
{
    private readonly IAiApiKeyRepository _keys;
    private readonly IAiUsageRepository _usage;
    private readonly Flexis.Application.Groups.IGroupRepository _groups;

    public AiDailyLimitService(IAiApiKeyRepository keys, IAiUsageRepository usage, Flexis.Application.Groups.IGroupRepository groups)
    {
        _keys = keys;
        _usage = usage;
        _groups = groups;
    }

    /// <summary>Start of today in the group's time zone (ADR 061), plus that zone's id.</summary>
    public async Task<(DateTimeOffset DayStart, string TimeZone)> TodayAsync(Guid userId, CancellationToken cancellationToken)
    {
        var zone = TimeZoneInfo.Utc;
        var id = (await _groups.GetAsync(userId, cancellationToken))?.TimeZoneId;
        if (!string.IsNullOrWhiteSpace(id))
        {
            try
            {
                zone = TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
            {
            }
        }

        var localToday = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).Date;
        var start = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localToday, DateTimeKind.Unspecified), zone);
        return (new DateTimeOffset(start, TimeSpan.Zero), zone.Id);
    }

    public async Task<AiDailyLimitStatus?> GetAsync(Guid userId, Guid apiKeyId, CancellationToken cancellationToken)
    {
        var key = await _keys.GetAsync(userId, apiKeyId, cancellationToken);
        if (key is null)
        {
            return null;
        }

        var (dayStart, zone) = await TodayAsync(userId, cancellationToken);
        var spent = (await _usage.SpendByKeySinceAsync(userId, dayStart, cancellationToken)).GetValueOrDefault(apiKeyId);
        return new AiDailyLimitStatus(key.Id, key.Name, key.DailyLimitEnabled, key.DailyLimitUsd, spent, zone);
    }

    /// <summary>Throws <see cref="ValidationFailedException"/> when the key's daily limit is reached.</summary>
    public async Task EnsureAvailableAsync(Guid userId, Guid? apiKeyId, CancellationToken cancellationToken)
    {
        if (apiKeyId is not { } id)
        {
            return;
        }

        if (await GetAsync(userId, id, cancellationToken) is { Reached: true } status)
        {
            throw new ValidationFailedException(status.Message);
        }
    }
}
