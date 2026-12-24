namespace Flexis.Application.JobApplication;

/// <summary>A profile sheet row an interview can belong to.</summary>
/// <param name="Tab">"" for the profile main tab, else the archive tab name.</param>
/// <param name="Match">For mail suggestions: "exact" or "close" company match, or "title" when only the job title
/// matched (the mail named no usable company); otherwise null.</param>
public sealed record InterviewRowOptionDto(
    Guid ProfileId,
    string ProfileTitle,
    string ListingKey,
    string ListingId,
    string Company,
    string Position,
    string Link,
    string Status,
    string Tab,
    string? Match);

/// <param name="Status">"not-started", "finished" or "cancelled".</param>
/// <param name="NeedsOutcome">Not started and its time has passed: ask if it finished or was cancelled.</param>
/// <param name="Linked">False when the interview names a row that is no longer on the profile sheet.</param>
public sealed record InterviewDto(
    Guid Id,
    Guid ProfileId,
    string ProfileTitle,
    string ListingKey,
    string ListingId,
    string Company,
    string Position,
    string Link,
    string ResumeUrl,
    bool Linked,
    string Title,
    DateTimeOffset? ScheduledAt,
    int DurationMinutes,
    string Status,
    DateTimeOffset? StatusChangedAt,
    bool NeedsOutcome,
    string Notes,
    string Source,
    Guid? MailConnectionId,
    string MessageId,
    DateTimeOffset CreatedAt,
    bool Merged = false,
    InterviewRejectionDto? Rejection = null,
    bool RejectionNeedsAttention = false);

/// <summary>A rejection mail that matches the interview's application (same company, similar or unknown role).</summary>
public sealed record InterviewRejectionDto(
    Guid MailboxId,
    string MessageId,
    DateTimeOffset ReceivedAt,
    string Subject,
    string From);

public sealed record InterviewKeepRequest(string MessageId);

/// <summary>A "scheduled" mail offered as a new interview, with the rows it most likely belongs to.</summary>
public sealed record InterviewSuggestionDto(
    Guid Id,
    Guid MailConnectionId,
    string MessageId,
    string Subject,
    string From,
    DateTimeOffset? ReceivedAt,
    bool Read,
    string Company,
    string Position,
    string Title,
    DateTimeOffset? ScheduledAt,
    int? DurationMinutes,
    IReadOnlyList<InterviewRowOptionDto> Candidates,
    Guid? SameAsInterviewId = null);

public sealed record InterviewCountsDto(
    int NotStarted,
    int Finished,
    int Cancelled,
    int NeedsOutcome,
    int Suggestions,
    int Rejected = 0,
    int NotBilled = 0);

public sealed record InterviewProfileDto(Guid Id, string Title);

public sealed record InterviewBoardDto(
    IReadOnlyList<InterviewProfileDto> Profiles,
    IReadOnlyList<InterviewDto> Interviews,
    IReadOnlyList<InterviewSuggestionDto> Suggestions,
    InterviewCountsDto Counts,
    IReadOnlyList<InterviewMailLinkDto>? MailLinks = null);

/// <summary>
/// What became of a mail that scheduled an interview, for Mail Check: "added" (an interview came from it, or it was
/// merged into one), "pending" (a suggestion waits for review) or "dismissed".
/// </summary>
public sealed record InterviewMailLinkDto(
    Guid MailConnectionId,
    string MessageId,
    string State,
    Guid? InterviewId,
    Guid? SuggestionId,
    DateTimeOffset? ScheduledAt);

/// <param name="ListingKey">The sheet row (from <see cref="InterviewRowOptionDto"/>); empty for an interview not
/// tied to a row, then <paramref name="Company"/> is required.</param>
/// <param name="Status">"not-started", "finished" or "cancelled"; null keeps the current one (new: not started).</param>
/// <param name="SuggestionId">The mail suggestion this interview comes from, which is then marked handled.</param>
public sealed record InterviewSaveRequest(
    Guid ProfileId,
    string? ListingKey,
    string? Company,
    string? Position,
    string? Link,
    string? Title,
    DateTimeOffset? ScheduledAt,
    int? DurationMinutes,
    string? Notes,
    string? Status,
    Guid? SuggestionId);

public sealed record InterviewStatusRequest(string Status);

/// <param name="InterviewId">The existing interview the suggestion's time, name and length are copied to.</param>
public sealed record InterviewMergeRequest(Guid InterviewId);
