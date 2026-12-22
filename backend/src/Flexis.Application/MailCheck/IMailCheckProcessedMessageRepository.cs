using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

public interface IMailCheckProcessedMessageRepository
{
    Task<IReadOnlySet<string>> FindExistingAsync(
        Guid mailConnectionId,
        IReadOnlyCollection<string> messageIds,
        CancellationToken cancellationToken);

    Task AddAsync(MailCheckProcessedMessage message, CancellationToken cancellationToken);

    Task UpsertAsync(MailCheckProcessedMessage message, CancellationToken cancellationToken);

    /// <summary>Labeled mail recorded before arrival times were kept (tracked, for filling them in).</summary>
    Task<IReadOnlyList<MailCheckProcessedMessage>> ListWithoutReceivedTimeAsync(
        Guid userId,
        int take,
        CancellationToken cancellationToken);

    /// <summary>Application mails (labels <paramref name="labels"/>) whose company hasn't been looked for yet; tracked.</summary>
    Task<IReadOnlyList<MailCheckProcessedMessage>> ListPendingJobDetailsAsync(
        Guid userId,
        IReadOnlyCollection<string> labels,
        int take,
        CancellationToken cancellationToken);

    /// <summary>Users that have application mails waiting for company / title extraction.</summary>
    Task<IReadOnlyList<Guid>> ListUsersWithPendingJobDetailsAsync(
        IReadOnlyCollection<string> labels,
        CancellationToken cancellationToken);

    /// <summary>All mails with one of <paramref name="labels"/> for a user, untracked.</summary>
    Task<IReadOnlyList<MailCheckProcessedMessage>> ListByLabelsAsync(
        Guid userId,
        IReadOnlyCollection<string> labels,
        CancellationToken cancellationToken);

    /// <summary>Tracked, for changes from the mail reader.</summary>
    Task<MailCheckProcessedMessage?> GetTrackedAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken);

    /// <summary>Read only: the records for these message ids in one mailbox.</summary>
    Task<IReadOnlyList<MailCheckProcessedMessage>> ListByMessageIdsAsync(
        Guid userId,
        Guid mailboxId,
        IReadOnlyCollection<string> messageIds,
        CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
