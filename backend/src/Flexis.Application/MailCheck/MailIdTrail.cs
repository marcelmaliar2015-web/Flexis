namespace Flexis.Application.MailCheck;

/// <summary>What Flexis remembers about a mail under an id it once had: enough to find the mail again.</summary>
/// <param name="CurrentId">The id Mail Check now keeps for the same mail (same mailbox, subject and arrival
/// time), when it has one that differs.</param>
public sealed record MailIdHint(string Subject, string FromAddress, DateTimeOffset? ReceivedAt, string? CurrentId);

/// <summary>
/// Outlook gives a mail a new id each time it moves folder. Mail Check's own record follows the mail, but other
/// places keep the id they saw first (desktop notifications, interview suggestions, interviews). This finds what
/// Flexis knew under an old id, and points those places at the new one once the mail is found again.
/// </summary>
public interface IMailIdTrail
{
    Task<MailIdHint?> FindAsync(Guid mailboxId, string staleId, CancellationToken cancellationToken);

    Task RepointAsync(Guid mailboxId, string oldId, string newId, CancellationToken cancellationToken);
}

public static class MailIdResolver
{
    /// <summary>The mail's id now, when <paramref name="staleId"/> no longer opens it; null when it is gone.
    /// Uses Mail Check's record when there is one, else what other parts of Flexis remember about the old id.</summary>
    public static async Task<string?> FindCurrentIdAsync(
        IMailMailbox mailbox,
        string token,
        IMailIdTrail trail,
        Guid mailboxId,
        string staleId,
        Flexis.Domain.MailCheck.MailCheckProcessedMessage? record,
        CancellationToken cancellationToken)
    {
        string? found = null;
        var hint = record is null ? await trail.FindAsync(mailboxId, staleId, cancellationToken) : null;
        if (hint?.CurrentId is { } current && current != staleId)
        {
            try
            {
                await mailbox.GetStateAsync(token, current, cancellationToken);
                found = current;
            }
            catch (Exception exception) when (MailCheckMailboxErrors.IsMissingMessage(exception))
            {
                // Moved again since: search below.
            }
        }

        var subject = record?.Subject ?? hint?.Subject ?? string.Empty;
        if (found is null && subject.Length > 0)
        {
            found = await mailbox.FindMovedMessageIdAsync(
                token,
                subject,
                record?.FromAddress ?? hint?.FromAddress ?? string.Empty,
                record?.ReceivedAt ?? hint?.ReceivedAt,
                new HashSet<string>(StringComparer.Ordinal),
                cancellationToken);
        }

        if (found is not null && found != staleId)
        {
            await trail.RepointAsync(mailboxId, staleId, found, cancellationToken);
        }

        return found;
    }
}
