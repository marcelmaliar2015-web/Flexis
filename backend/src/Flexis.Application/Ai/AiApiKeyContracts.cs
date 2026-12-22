namespace Flexis.Application.Ai;

/// <param name="Provider"><c>anthropic</c> or <c>openai</c>.</param>
/// <param name="Hint">Masked key, e.g. <c>sk-ant-api…x7Qa</c>.</param>
/// <param name="Warning">Set when the saved secret does not look like a key for <paramref name="Provider"/>.</param>
/// <param name="UsedBy">Features that use this key: "Mail Check" and resume profile titles.</param>
public sealed record AiApiKeyDto(
    Guid Id,
    string Name,
    string Provider,
    string Hint,
    string? Warning,
    IReadOnlyList<string> UsedBy,
    DateTimeOffset CreatedAt,
    DateTimeOffset UpdatedAt,
    bool DailyLimitEnabled = false,
    decimal DailyLimitUsd = 0,
    decimal SpentTodayUsd = 0,
    bool LimitReached = false,
    string TimeZone = "UTC");

public sealed record AiApiKeyCreateRequest(string? Name, string? Provider, string? Key);

/// <param name="Key">New secret. Empty keeps the saved one.</param>
/// <param name="Provider">Only applies together with a new <paramref name="Key"/>.</param>
/// <param name="DailyLimitUsd">Required (more than 0) when <paramref name="DailyLimitEnabled"/> is true.</param>
public sealed record AiApiKeyUpdateRequest(
    string? Name,
    string? Provider,
    string? Key,
    bool? DailyLimitEnabled = null,
    decimal? DailyLimitUsd = null);

/// <summary>Short form used by feature dropdowns.</summary>
public sealed record AiApiKeyOptionDto(Guid Id, string Name, string Provider);

/// <param name="InputPerMillion">List price in USD per 1M input tokens; null when Flexis has no price for it.</param>
public sealed record AiModelDto(
    string Id,
    bool Recommended,
    decimal? InputPerMillion = null,
    decimal? OutputPerMillion = null,
    string? PriceNote = null);

public sealed record AiModelsDto(IReadOnlyList<AiModelDto> Models);

/// <param name="ApiKeyId">Assigned key, or null.</param>
/// <param name="Status"><c>ready</c>, <c>unassigned</c>, or <c>problem</c>.</param>
/// <param name="Detail">What is wrong when <paramref name="Status"/> is not ready.</param>
/// <param name="Model">Model this feature uses with the assigned key.</param>
public sealed record AiKeyAssignmentDto(
    string Feature,
    Guid? ProfileId,
    Guid? ApiKeyId,
    string Status,
    string? Detail,
    string? Model,
    bool ModelIsDefault = false,
    string? DefaultModel = null);

/// <summary>Settings → API keys page: saved keys plus which key Mail Check and each resume profile use.</summary>
public sealed record AiApiKeyBoardDto(
    IReadOnlyList<AiApiKeyDto> Keys,
    AiKeyAssignmentDto MailCheck,
    IReadOnlyList<AiKeyAssignmentDto> ResumeProfiles);

/// <param name="ApiKeyId">Key to assign, or null to unassign.</param>
/// <param name="Model">Model for that key: null keeps the saved one, empty means the default (resume profiles only).</param>
public sealed record AiKeyAssignRequest(Guid? ApiKeyId, string? Model = null);
