using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public sealed record MailMessageRef(string Id, long SortDateMs = 0);

public sealed record MailCandidatePage(IReadOnlyList<MailMessageRef> Messages, string? NextPageToken);

public sealed record MailMessageContent(
    string Id,
    string ThreadId,
    string Subject,
    string From,
    string Date,
    string Snippet,
    string Body,
    IReadOnlyList<string> LabelIds,
    DateTimeOffset? ReceivedAt = null,
    MailInvitation? Invitation = null);

/// <summary>A message as the Inbox reader shows it: full HTML (or text) body, recipients, attachments and, for a
/// calendar mail, the invitation it carries.</summary>
public sealed record MailMessageView(
    string Id,
    string ThreadId,
    string Subject,
    string From,
    string To,
    string Cc,
    DateTimeOffset? ReceivedAt,
    string Html,
    string Text,
    IReadOnlyList<string> Attachments,
    MailInvitation? Invitation = null);

public sealed record MailLabeledMessage(
    string Id,
    string ThreadId,
    string Subject,
    string From,
    string Date,
    string Snippet,
    MailCheckLabel Label,
    bool Starred);

/// <summary>A message's mailbox state for the reader. <paramref name="LabelIds"/> are provider label ids (Gmail
/// label ids, Outlook category names).</summary>
public sealed record MailMessageState(string Id, bool Pinned, bool Read, bool InTrash, IReadOnlyList<string> LabelIds);

/// <summary>A message in the mailbox trash (Gmail Trash, Outlook Deleted Items). <paramref name="LabelIds"/> are
/// provider label ids (Gmail) or category names (Outlook).</summary>
public sealed record MailTrashedMessage(
    string Id,
    string ThreadId,
    string Subject,
    string From,
    DateTimeOffset? ReceivedAt,
    string Snippet,
    IReadOnlyList<string> LabelIds,
    bool Read);

/// <param name="Total">How many mails the trash holds (without a search); null when unknown.</param>
public sealed record MailTrashPage(IReadOnlyList<MailTrashedMessage> Items, string? NextPageToken, int? Total);

public interface IMailMailbox
{
    /// <summary>One page of the trash, newest first, optionally matching <paramref name="search"/> (the provider's own
    /// search: subject, sender and body). Pass the previous page's token for the next page.</summary>
    Task<MailTrashPage> ListTrashAsync(
        string accessToken,
        string? search,
        int take,
        string? pageToken,
        CancellationToken cancellationToken);

    Task<MailMessageState> GetStateAsync(string accessToken, string messageId, CancellationToken cancellationToken);

    /// <summary>Gmail: star / unstar. Outlook: pin to the top / unpin.</summary>
    Task SetPinnedAsync(string accessToken, string messageId, bool pinned, CancellationToken cancellationToken);

    Task SetReadAsync(string accessToken, string messageId, bool read, CancellationToken cancellationToken);

    /// <summary>Removes <paramref name="removeLabelIds"/> and adds <paramref name="addLabelId"/>.</summary>
    Task SetLabelAsync(
        string accessToken,
        string messageId,
        IReadOnlyCollection<string> removeLabelIds,
        string addLabelId,
        CancellationToken cancellationToken);

    /// <summary>Out of the trash, back to the inbox. Returns the message id afterwards (Outlook: new id).</summary>
    Task<string> RestoreAsync(string accessToken, string messageId, CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<MailCheckLabel, string>> EnsureLabelsAsync(
        string accessToken,
        IReadOnlyCollection<MailCheckLabel> labels,
        CancellationToken cancellationToken);

    Task<MailCandidatePage> ListCandidatesAsync(
        string accessToken,
        string? pageToken,
        CancellationToken cancellationToken);

    Task<MailMessageContent> GetMessageAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken);

    /// <summary>Full message for reading (not truncated for the classifier).</summary>
    Task<MailMessageView> GetMessageViewAsync(
        string accessToken,
        string messageId,
        CancellationToken cancellationToken);

    /// <summary>
    /// Finds a message again after its id changed (Outlook gives a message a new id when it moves folder).
    /// Null when not found or when the provider's ids never change (Gmail).
    /// </summary>
    Task<string?> FindMovedMessageIdAsync(
        string accessToken,
        string subject,
        string from,
        DateTimeOffset? receivedAt,
        IReadOnlySet<string> excludeIds,
        CancellationToken cancellationToken);

    /// <summary>Returns the message id afterwards: Outlook gives a message a new id when it moves (junk → inbox).</summary>
    Task<string> ApplyLabelAsync(
        string accessToken,
        string messageId,
        string labelId,
        IReadOnlyList<string> currentLabelIds,
        bool gmailStar,
        bool pinAction,
        CancellationToken cancellationToken);

    Task MarkAsReadAsync(
        string accessToken,
        string messageId,
        IReadOnlyList<string> currentLabelIds,
        CancellationToken cancellationToken);

    /// <summary>Returns the message id afterwards (Outlook: the id in Deleted Items).</summary>
    Task<string> TrashAsync(string accessToken, string messageId, CancellationToken cancellationToken);

    Task CreateDraftReplyAsync(
        string accessToken,
        MailMessageContent message,
        string replyBody,
        CancellationToken cancellationToken);

    /// <param name="receivedBefore">When set, only mail received before this time is listed (oldest first).</param>
    Task<IReadOnlyList<MailLabeledMessage>> ListLabeledAsync(
        string accessToken,
        IReadOnlyDictionary<MailCheckLabel, string> labels,
        MailCheckLabel? filter,
        CancellationToken cancellationToken,
        DateTimeOffset? receivedBefore = null);
}
