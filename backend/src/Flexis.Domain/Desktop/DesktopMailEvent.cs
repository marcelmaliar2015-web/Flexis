namespace Flexis.Domain.Desktop;

/// <summary>
/// A new mail Mail Check labelled (not relabels from the reader: the user did those), kept for Flexis Desktop's live
/// stream. <see cref="Sequence"/> only grows, so it is the stream cursor: a reconnecting app asks for everything after
/// the last one it saw. Old events are pruned.
/// </summary>
public sealed class DesktopMailEvent
{
    private DesktopMailEvent()
    {
        MailboxEmail = string.Empty;
        MessageId = string.Empty;
        Label = string.Empty;
        Subject = string.Empty;
        FromAddress = string.Empty;
    }

    public long Sequence { get; private set; }

    public Guid UserId { get; private set; }

    public Guid MailConnectionId { get; private set; }

    public string MailboxEmail { get; private set; }

    public string MessageId { get; private set; }

    /// <summary>Mail Check label slug, e.g. schedule.</summary>
    public string Label { get; private set; }

    public string Subject { get; private set; }

    public string FromAddress { get; private set; }

    public DateTimeOffset? ReceivedAt { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static DesktopMailEvent Create(
        Guid userId,
        Guid mailConnectionId,
        string mailboxEmail,
        string messageId,
        string label,
        string subject,
        string fromAddress,
        DateTimeOffset? receivedAt,
        DateTimeOffset now) => new()
    {
        UserId = userId,
        MailConnectionId = mailConnectionId,
        MailboxEmail = Clip(mailboxEmail, 320),
        MessageId = Clip(messageId, 512),
        Label = Clip(label, 40),
        Subject = Clip(subject, 500),
        FromAddress = Clip(fromAddress, 320),
        ReceivedAt = receivedAt,
        CreatedAt = now
    };

    private static string Clip(string value, int max)
    {
        var trimmed = (value ?? string.Empty).Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}
