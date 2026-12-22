using System.Text.Json.Serialization;

namespace Flexis.Application.Assistant;

// ---- Search (fast, no AI) -------------------------------------------------------------------------------------

/// <param name="Query">Smart query: a job ID (FX-00123), a link, free text, or field filters (company:stripe).</param>
/// <param name="Profile">Profile title (exact, case-insensitive).</param>
/// <param name="Status">Sheet status (Applied, Interview, …); "none" matches rows without a status.</param>
/// <param name="Source">profile | archive | search-base; empty means all.</param>
/// <param name="Limit">Most hits to return (1–50, default 30).</param>
public sealed record AssistantSearchRequest(
    string? Query,
    string? Profile = null,
    string? Status = null,
    string? Source = null,
    int? Limit = null);

/// <summary>
/// Same fields (and JSON names) as <c>JobSearchHitDto</c>, so the UI reuses its <c>JobSearchHit</c> type, plus the
/// dates the assistant shows ("added 3 days ago").
/// </summary>
public sealed record AssistantJobHitDto(
    int Rank,
    double Score,
    string Profile,
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string Download,
    string Status,
    string Issue,
    string Source,
    string SpreadsheetUrl,
    Guid? ProfileId,
    string ListingId,
    string ResumeUrl,
    DateTimeOffset? AddedAt,
    DateTimeOffset? StatusChangedAt);

/// <summary>How the smart input was read, so the UI can show "Searching job ID FX-00123".</summary>
public sealed record AssistantQueryDto(
    string Kind,
    string Text,
    string? Id,
    string? Link,
    string? Company,
    string? Position,
    string? Status,
    string? Profile);

public sealed record AssistantSearchResultDto(
    IReadOnlyList<AssistantJobHitDto> Items,
    int Total,
    int Scanned,
    AssistantQueryDto Query);

// ---- Chat (SSE) -----------------------------------------------------------------------------------------------

public sealed record AssistantChatMessageDto(string Role, string Content);

/// <param name="Messages">The conversation so far, oldest first; the last one is the new user question.</param>
public sealed record AssistantChatRequest(IReadOnlyList<AssistantChatMessageDto> Messages);

/// <summary>Stream event names (the SSE <c>event:</c> field).</summary>
public static class AssistantEventNames
{
    public const string Tool = "tool";
    public const string Delta = "delta";
    public const string Results = "results";
    public const string Done = "done";
    public const string Error = "error";
}

/// <summary>One server-sent event: name plus a JSON payload.</summary>
public sealed record AssistantStreamEvent(string Name, object Payload);

/// <summary><c>tool</c>: what the assistant is doing ("Searching Stripe…"). Phase: start | end.</summary>
public sealed record AssistantToolEventDto(string Id, string Name, string Label, string Phase, int? Count);

/// <summary><c>delta</c>: a piece of the answer text (already link-checked).</summary>
public sealed record AssistantDeltaEventDto(string Text);

/// <summary>
/// <c>results</c>: job cards from one tool call. Cards are numbered across the whole answer; the answer cites
/// them as [n]. <paramref name="Kind"/> is list | detail | stats.
/// </summary>
public sealed record AssistantResultsEventDto(
    string ToolCallId,
    string Kind,
    string Title,
    IReadOnlyList<AssistantCardDto> Cards,
    AssistantStatsDto? Stats,
    int Total,
    AssistantSearchRequest? OpenInSearch);

/// <summary>A job card: the hit plus its citation number and (for get_job) its timeline.</summary>
public sealed record AssistantCardDto(
    int Ref,
    AssistantJobHitDto Job,
    IReadOnlyList<AssistantTimelineItemDto>? Timeline,
    IReadOnlyList<AssistantInterviewDto>? Interviews);

public sealed record AssistantTimelineItemDto(string Status, DateTimeOffset At);

public sealed record AssistantInterviewDto(string Title, DateTimeOffset? ScheduledAt, string Status);

public sealed record AssistantStatsDto(
    string Metric,
    string Period,
    string GroupBy,
    DateTimeOffset From,
    DateTimeOffset To,
    int Total,
    IReadOnlyList<AssistantStatsBucketDto> Buckets);

public sealed record AssistantStatsBucketDto(string Key, string Label, int Count);

/// <summary><c>done</c>: totals for the whole answer (all model calls of the tool loop).</summary>
public sealed record AssistantDoneEventDto(
    string Provider,
    string Model,
    int ModelCalls,
    int InputTokens,
    int OutputTokens,
    decimal CostUsd,
    long LatencyMs,
    string StopReason);

/// <summary>
/// <c>error</c>: a plain-language message plus a code the UI maps to an action. Codes: disabled, no-key, key-problem,
/// limit, member-limit, permission, provider, refusal, too-long, cancelled, internal.
/// </summary>
public sealed record AssistantErrorEventDto(string Code, string Message);

// ---- Settings --------------------------------------------------------------------------------------------------

public sealed record AssistantKeyOptionDto(Guid Id, string Name, string Provider);

/// <param name="Status">ready | disabled | no-key | problem.</param>
/// <param name="CanEdit">The caller may change these settings (Integrations Edit).</param>
public sealed record AssistantSettingsDto(
    bool Enabled,
    Guid? ApiKeyId,
    string? Provider,
    string Model,
    string EffectiveModel,
    bool ModelIsDefault,
    string AnswerStyle,
    int MaxResults,
    int? DailyMessageLimit,
    DateTimeOffset? UpdatedAt,
    string Status,
    string? StatusDetail,
    bool CanEdit,
    IReadOnlyList<AssistantKeyOptionDto> Keys,
    IReadOnlyDictionary<string, string> DefaultModels);

public sealed record AssistantSettingsUpdate(
    bool Enabled,
    Guid? ApiKeyId,
    string? Model,
    string? AnswerStyle,
    int? MaxResults,
    int? DailyMessageLimit);

/// <summary>What the member-facing panel needs to know before showing Ask AI.</summary>
/// <param name="Status">ready | disabled | no-key | problem.</param>
public sealed record AssistantStatusDto(
    string Status,
    string? Message,
    string? Provider,
    string? Model,
    int MaxResults,
    int? DailyMessageLimit,
    int? MessagesLeftToday);

public sealed record AssistantTestResultDto(
    bool Ok,
    string Question,
    string Answer,
    string Provider,
    string Model,
    long LatencyMs,
    int InputTokens,
    int OutputTokens,
    decimal CostUsd,
    int ToolCalls,
    string? Error);

/// <summary>Helper for JSON enums written as lowercase strings.</summary>
internal static class AssistantJson
{
    public static readonly System.Text.Json.JsonSerializerOptions Options = new(System.Text.Json.JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };
}
