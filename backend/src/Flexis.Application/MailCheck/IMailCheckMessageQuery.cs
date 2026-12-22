using Flexis.Domain.MailCheck;

namespace Flexis.Application.MailCheck;

/// <summary>One labeled mail for the Inbox overview: when it arrived (or was labeled), its label and mailbox.</summary>
public sealed record MailStatRow(DateTimeOffset At, string Label, Guid MailConnectionId);

/// <summary>Read side of the labeled-mail record, for the Inbox overview and message list.</summary>
public interface IMailCheckMessageQuery
{
    Task<IReadOnlyList<MailStatRow>> ListStatRowsAsync(
        Guid userId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        Guid? mailboxId,
        CancellationToken cancellationToken);

    Task<(IReadOnlyList<MailCheckProcessedMessage> Items, int Total)> ListMessagesAsync(
        Guid userId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        Guid? mailboxId,
        string? storedLabel,
        string? search,
        int skip,
        int take,
        CancellationToken cancellationToken);

    Task<DateTimeOffset?> FirstRecordedAtAsync(Guid userId, CancellationToken cancellationToken);

    Task<MailCheckProcessedMessage?> GetAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken);
}
