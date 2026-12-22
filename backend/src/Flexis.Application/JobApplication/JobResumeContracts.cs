namespace Flexis.Application.JobApplication;

public sealed record JobResumeBoardDto(
    string? JobMasterUrl,
    IReadOnlyList<string> OwnerOptions,
    IReadOnlyList<JobResumeProfileRowDto> Profiles,
    IReadOnlyList<JobResumeMethodDto> Methods,
    IReadOnlyList<JobResumeStyleDto> Styles,
    JobResumeModelDefaultsDto ModelDefaults);

/// <param name="Method">Generation method slug (<c>generic</c>).</param>
/// <param name="ApiKeyId">Key assigned on Settings → API keys, or null.</param>
/// <param name="Provider">Assigned key's provider slug (<c>openai</c> or <c>anthropic</c>), or null.</param>
/// <param name="Model">Effective model id (empty when no key is assigned).</param>
/// <param name="ModelIsDefault">True when no model is saved and <see cref="Model"/> is the cost-effective default.</param>
public sealed record JobResumeProfileRowDto(
    Guid ProfileId,
    string Title,
    string Url,
    string Method,
    string Prompt,
    int? ResumeStyle,
    string Owner,
    Guid? ApiKeyId,
    string? ApiKeyName,
    string? Provider,
    string Model,
    bool ModelIsDefault,
    string CareerPrompt,
    string TwoStepResumePrompt);

public sealed record JobResumeMethodDto(string Id, string Name, string Description);

public sealed record JobResumeStyleDto(int Id, string Name, string Description);

public sealed record JobResumeModelDefaultsDto(
    string OpenAiDefaultModel,
    string AnthropicDefaultModel);

public sealed record JobResumeOwnerOptionsWriteRequest(IReadOnlyList<string> OwnerOptions);

public sealed record JobResumeProfileWriteRequest(
    string? Prompt,
    int? ResumeStyle,
    string? Owner,
    string? Method = null,
    string? Model = null,
    string? CareerPrompt = null,
    string? TwoStepResumePrompt = null);

/// <param name="Status"><c>none</c>, <c>generated</c>, <c>failed</c>, <c>queued</c>, or <c>running</c>.</param>
public sealed record JobResumeListingDto(
    int RowNumber,
    string ListingKey,
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string DownloadUrl,
    string Status,
    string? Error,
    DateTimeOffset? GeneratedAt,
    bool HasContent,
    bool Locked = false);

public sealed record JobResumeListingsDto(
    Guid ProfileId,
    string ProfileTitle,
    IReadOnlyList<JobResumeListingDto> Listings,
    int GeneratedCount,
    bool Ready,
    string? NotReadyReason,
    string Provider,
    string Model,
    int StyleId,
    JobResumeRunDto? ActiveRun);

public sealed record JobResumeGenerateItem(int RowNumber, string ListingKey);

public sealed record JobResumeGenerateRequest(IReadOnlyList<JobResumeGenerateItem> Items);

/// <param name="State"><c>running</c>, <c>completed</c>, or <c>cancelled</c>.</param>
public sealed record JobResumeRunDto(
    Guid RunId,
    Guid ProfileId,
    string ProfileTitle,
    string State,
    int Total,
    int Completed,
    int Succeeded,
    int Failed,
    string Provider,
    string Model,
    DateTimeOffset StartedAt,
    DateTimeOffset? FinishedAt,
    IReadOnlyList<JobResumeRunItemDto> Items);

/// <param name="State"><c>queued</c>, <c>running</c>, <c>succeeded</c>, <c>failed</c>, or <c>skipped</c>.</param>
public sealed record JobResumeRunItemDto(
    string ListingKey,
    int RowNumber,
    string CompanyName,
    string Position,
    string State,
    string? Url,
    string? Error,
    DateTimeOffset? StartedAt,
    DateTimeOffset? FinishedAt,
    IReadOnlyList<JobResumeRunStepDto> Steps);

/// <summary>One step of generating a listing's resume. <c>State</c>: pending, running, done, failed, or skipped.</summary>
public sealed record JobResumeRunStepDto(
    string Key,
    string Label,
    string State,
    DateTimeOffset? StartedAt,
    DateTimeOffset? FinishedAt,
    string? Detail);

/// <summary>Resume counts for one profile's main tab. <c>Error</c> is set when the sheet could not be read.</summary>
public sealed record JobResumeProfileSummaryDto(
    Guid ProfileId,
    string ProfileTitle,
    int TotalRows,
    int Generated,
    int ToGenerate,
    string? Error,
    int Locked = 0);

/// <summary>Prompt sent and raw AI reply for the latest generation attempt of one listing.</summary>
public sealed record JobResumeContentDto(
    string CompanyName,
    string Position,
    DateTimeOffset GeneratedAt,
    bool Succeeded,
    string? Error,
    string Provider,
    string Model,
    int StyleId,
    int PromptTokens,
    int CompletionTokens,
    decimal EstimatedCostUsd,
    string SystemPrompt,
    string UserPrompt,
    string Response,
    string? ResumeUrl,
    string? PromptFileUrl,
    string Method = "generic",
    string? CareerPrompt = null,
    string? CareerResponse = null,
    string? CareerText = null);
