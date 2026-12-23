namespace Flexis.Domain.JobApplication;

public enum JobInterviewStatus
{
    NotStarted = 0,
    Finished = 1,
    Cancelled = 2,

    /// <summary>Took place like <see cref="Finished"/>, but is not billed: never counts on Financial or invoices.</summary>
    NotBilled = 3
}

/// <summary>
/// One interview for an application (a profile sheet row). Only <see cref="JobInterviewStatus.Finished"/> interviews
/// count on Financial and invoices; <see cref="JobInterviewStatus.NotBilled"/> (held, not billed) and cancelled ones
/// never do. Added by hand or from a "scheduled" mail suggestion.
/// </summary>
public sealed class JobInterview
{
    public const int DefaultDurationMinutes = 60;

    private JobInterview()
    {
        ListingKey = string.Empty;
        CompanyName = string.Empty;
        Position = string.Empty;
        Link = string.Empty;
        Title = string.Empty;
        Notes = string.Empty;
        Source = "manual";
        MessageId = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid ProfileId { get; private set; }

    /// <summary>Normalized company, position, and link of the sheet row; empty when not linked to a row.</summary>
    public string ListingKey { get; private set; }

    public string CompanyName { get; private set; }

    public string Position { get; private set; }

    public string Link { get; private set; }

    /// <summary>What the interview is, for example "Phone screen with recruiter".</summary>
    public string Title { get; private set; }

    public DateTimeOffset? ScheduledAt { get; private set; }

    public int DurationMinutes { get; private set; }

    public JobInterviewStatus Status { get; private set; }

    public DateTimeOffset? StatusChangedAt { get; private set; }

    public string Notes { get; private set; }

    /// <summary>"mail" (from a scheduled-mail suggestion) or "manual".</summary>
    public string Source { get; private set; }

    public Guid? MailConnectionId { get; private set; }

    public string MessageId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    /// <summary>The rejection mail the user chose to ignore for this interview ("Keep interview").</summary>
    public string RejectionKeptMessageId { get; private set; } = string.Empty;

    public void KeepDespiteRejection(string messageId, DateTimeOffset now)
    {
        RejectionKeptMessageId = Truncate(messageId, 512);
        UpdatedAt = now;
    }

    /// <summary>Not started, and its time (plus duration) has passed: ask whether it finished or was cancelled.</summary>
    public bool NeedsOutcome(DateTimeOffset now) =>
        Status == JobInterviewStatus.NotStarted
        && ScheduledAt is { } at
        && at.AddMinutes(DurationMinutes) <= now;

    public static JobInterview Create(
        Guid userId,
        Guid profileId,
        string source,
        Guid? mailConnectionId,
        string messageId,
        DateTimeOffset now)
    {
        return new JobInterview
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            ProfileId = profileId,
            Source = source == "mail" ? "mail" : "manual",
            MailConnectionId = mailConnectionId,
            MessageId = Truncate(messageId, 512),
            DurationMinutes = DefaultDurationMinutes,
            Status = JobInterviewStatus.NotStarted,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public void Update(
        Guid profileId,
        string listingKey,
        string companyName,
        string position,
        string link,
        string title,
        DateTimeOffset? scheduledAt,
        int durationMinutes,
        string notes,
        DateTimeOffset now)
    {
        ProfileId = profileId;
        ListingKey = Truncate(listingKey, 2048);
        CompanyName = Truncate(companyName.Trim(), 300);
        Position = Truncate(position.Trim(), 300);
        Link = Truncate(link.Trim(), 2048);
        Title = Truncate(title.Trim(), 300);
        ScheduledAt = scheduledAt?.ToUniversalTime();
        DurationMinutes = Math.Clamp(durationMinutes, 5, 24 * 60);
        Notes = Truncate(notes.Trim(), 2000);
        UpdatedAt = now;
    }

    public void SetStatus(JobInterviewStatus status, DateTimeOffset now)
    {
        if (Status == status)
        {
            return;
        }

        Status = status;
        StatusChangedAt = now;
        UpdatedAt = now;
    }

    private static string Truncate(string? value, int max)
    {
        var text = value ?? string.Empty;
        return text.Length > max ? text[..max] : text;
    }
}

public enum JobInterviewSuggestionState
{
    Pending = 0,
    Accepted = 1,
    Dismissed = 2
}

/// <summary>
/// A mail Mail Check labelled "scheduled", offered as a new interview. The company, role, interview name and time
/// are read from the mail by AI when a Mail Check key is set; otherwise they stay blank for the user to fill in.
/// </summary>
public sealed class JobInterviewSuggestion
{
    private JobInterviewSuggestion()
    {
        MessageId = string.Empty;
        Subject = string.Empty;
        FromAddress = string.Empty;
        Company = string.Empty;
        Position = string.Empty;
        Title = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid MailConnectionId { get; private set; }

    public string MessageId { get; private set; }

    public string Subject { get; private set; }

    public string FromAddress { get; private set; }

    public DateTimeOffset? ReceivedAt { get; private set; }

    public string Company { get; private set; }

    public string Position { get; private set; }

    public string Title { get; private set; }

    public DateTimeOffset? ScheduledAt { get; private set; }

    public int? DurationMinutes { get; private set; }

    /// <summary>True once AI read the mail (or there was no key to read it with).</summary>
    public bool Read { get; private set; }

    public JobInterviewSuggestionState State { get; private set; }

    public Guid? InterviewId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? HandledAt { get; private set; }

    public static JobInterviewSuggestion Create(
        Guid userId,
        Guid mailConnectionId,
        string messageId,
        string subject,
        string fromAddress,
        DateTimeOffset? receivedAt,
        DateTimeOffset now)
    {
        return new JobInterviewSuggestion
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            MailConnectionId = mailConnectionId,
            MessageId = Truncate(messageId, 512),
            Subject = Truncate(subject, 1000),
            FromAddress = Truncate(fromAddress, 500),
            ReceivedAt = receivedAt,
            State = JobInterviewSuggestionState.Pending,
            CreatedAt = now
        };
    }

    public void SetDetails(string company, string position, string title, DateTimeOffset? scheduledAt, int? durationMinutes)
    {
        Company = Truncate(company.Trim(), 300);
        Position = Truncate(position.Trim(), 300);
        Title = Truncate(title.Trim(), 300);
        ScheduledAt = scheduledAt?.ToUniversalTime();
        DurationMinutes = durationMinutes is > 0 and <= 24 * 60 ? durationMinutes : null;
        Read = true;
    }

    public void Accept(Guid interviewId, DateTimeOffset now)
    {
        State = JobInterviewSuggestionState.Accepted;
        InterviewId = interviewId;
        HandledAt = now;
    }

    public void Dismiss(DateTimeOffset now)
    {
        State = JobInterviewSuggestionState.Dismissed;
        HandledAt = now;
    }

    public void Restore()
    {
        State = JobInterviewSuggestionState.Pending;
        InterviewId = null;
        HandledAt = null;
    }

    private static string Truncate(string? value, int max)
    {
        var text = value ?? string.Empty;
        return text.Length > max ? text[..max] : text;
    }
}
