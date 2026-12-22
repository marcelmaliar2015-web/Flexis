namespace Flexis.Domain.MailCheck;

public sealed class MailCheckProcessedMessage
{
    private MailCheckProcessedMessage()
    {
        MessageId = string.Empty;
        Label = string.Empty;
        ThreadId = string.Empty;
        Subject = string.Empty;
        FromAddress = string.Empty;
        Snippet = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid MailConnectionId { get; private set; }

    public string MessageId { get; private set; }

    public string Label { get; private set; }

    public DateTimeOffset ProcessedAt { get; private set; }

    public string ThreadId { get; private set; }

    public string Subject { get; private set; }

    public string FromAddress { get; private set; }

    public string Snippet { get; private set; }

    /// <summary>When the mail arrived in the mailbox; null for records made before this was kept.</summary>
    public DateTimeOffset? ReceivedAt { get; private set; }

    public static MailCheckProcessedMessage Create(
        Guid userId,
        Guid mailConnectionId,
        string messageId,
        MailCheckLabel label)
    {
        return new MailCheckProcessedMessage
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            MailConnectionId = mailConnectionId,
            MessageId = messageId,
            Label = label.ToString().ToLowerInvariant(),
            ProcessedAt = DateTimeOffset.UtcNow
        };
    }

    /// <summary>Keeps what the Inbox overview and message list show. Empty values never overwrite known ones.</summary>
    public MailCheckProcessedMessage Describe(
        string threadId,
        string subject,
        string fromAddress,
        string snippet,
        DateTimeOffset? receivedAt)
    {
        ThreadId = Pick(threadId, ThreadId, 256);
        Subject = Pick(subject, Subject, 500);
        FromAddress = Pick(fromAddress, FromAddress, 500);
        Snippet = Pick(snippet, Snippet, 500);
        ReceivedAt = receivedAt ?? ReceivedAt;
        return this;
    }

    public void CopyDescriptionFrom(MailCheckProcessedMessage other)
    {
        Describe(other.ThreadId, other.Subject, other.FromAddress, other.Snippet, other.ReceivedAt);
    }

    private static string Pick(string? value, string current, int max)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return current;
        }

        var trimmed = value.Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }

    /// <summary>Employer named in an application mail (found by AI), for matching to profile sheet rows.</summary>
    public string JobCompany { get; private set; } = string.Empty;

    /// <summary>Job title named in an application mail (found by AI); may be empty.</summary>
    public string JobTitle { get; private set; } = string.Empty;

    /// <summary>When company / title were looked for; null = not yet.</summary>
    public DateTimeOffset? JobExtractedAt { get; private set; }

    public void SetJobDetails(string company, string title, DateTimeOffset at)
    {
        JobCompany = Pick(company, string.Empty, 200);
        JobTitle = Pick(title, string.Empty, 300);
        JobExtractedAt = at;
    }

    /// <summary>The mail can't be read any more: use the labeled time so it is not looked up again.</summary>
    public void SettleReceivedAtToProcessed() => ReceivedAt ??= ProcessedAt;

    /// <summary>Points the record at the message's current id after the mailbox moved it (Outlook).</summary>
    public void ReplaceMessageId(string messageId)
    {
        if (!string.IsNullOrWhiteSpace(messageId))
        {
            MessageId = messageId;
        }
    }

    public void UpdateLabel(MailCheckLabel label)
    {
        Label = label.ToString().ToLowerInvariant();
        ProcessedAt = DateTimeOffset.UtcNow;
    }
}
