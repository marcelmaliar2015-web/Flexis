using Flexis.Application.MailCheck;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Persistence.Postgres.MailCheck;

internal sealed class MailIdTrail : IMailIdTrail
{
    private readonly FlexisDbContext _db;
    private readonly ILogger<MailIdTrail> _logger;

    public MailIdTrail(FlexisDbContext db, ILogger<MailIdTrail> logger)
    {
        _db = db;
        _logger = logger;
    }

    public async Task<MailIdHint?> FindAsync(Guid mailboxId, string staleId, CancellationToken cancellationToken)
    {
        // A desktop notification keeps the subject, sender and arrival time; the action log keeps subject and sender.
        var seen = await _db.DesktopMailEvents.AsNoTracking()
            .Where(item => item.MailConnectionId == mailboxId && item.MessageId == staleId)
            .OrderByDescending(item => item.CreatedAt)
            .Select(item => new { item.Subject, item.FromAddress, item.ReceivedAt })
            .FirstOrDefaultAsync(cancellationToken);
        var subject = seen?.Subject ?? string.Empty;
        var from = seen?.FromAddress ?? string.Empty;
        var receivedAt = seen?.ReceivedAt;
        if (subject.Length == 0)
        {
            var logged = await _db.MailCheckActionLogs.AsNoTracking()
                .Where(item => item.MailConnectionId == mailboxId && item.MessageId == staleId && item.Subject != "")
                .OrderByDescending(item => item.OccurredAt)
                .Select(item => new { item.Subject, item.FromAddress })
                .FirstOrDefaultAsync(cancellationToken);
            subject = logged?.Subject ?? string.Empty;
            from = from.Length > 0 ? from : logged?.FromAddress ?? string.Empty;
        }

        if (subject.Length == 0)
        {
            return null;
        }

        // Mail Check's record follows the mail to its new id: the same mail is the one with this subject that
        // arrived at the same moment.
        string? current = null;
        if (receivedAt is { } at)
        {
            var low = at.AddSeconds(-2);
            var high = at.AddSeconds(2);
            current = await _db.MailCheckProcessedMessages.AsNoTracking()
                .Where(item => item.MailConnectionId == mailboxId
                    && item.Subject == subject
                    && item.ReceivedAt >= low
                    && item.ReceivedAt <= high
                    && item.MessageId != staleId)
                .OrderByDescending(item => item.ProcessedAt)
                .Select(item => item.MessageId)
                .FirstOrDefaultAsync(cancellationToken);
        }

        return new MailIdHint(subject, from, receivedAt, current);
    }

    public async Task RepointAsync(Guid mailboxId, string oldId, string newId, CancellationToken cancellationToken)
    {
        await Try("desktop notifications", () => _db.DesktopMailEvents
            .Where(item => item.MailConnectionId == mailboxId && item.MessageId == oldId)
            .ExecuteUpdateAsync(set => set.SetProperty(item => item.MessageId, newId), cancellationToken));
        await Try("interview suggestions", () => _db.JobInterviewSuggestions
            .Where(item => item.MailConnectionId == mailboxId && item.MessageId == oldId)
            .ExecuteUpdateAsync(set => set.SetProperty(item => item.MessageId, newId), cancellationToken));
        await Try("interviews", () => _db.JobInterviews
            .Where(item => item.MailConnectionId == mailboxId && item.MessageId == oldId)
            .ExecuteUpdateAsync(set => set.SetProperty(item => item.MessageId, newId), cancellationToken));
    }

    private async Task Try(string what, Func<Task<int>> update)
    {
        try
        {
            await update();
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            // A row may already exist under the new id (unique index): keep the old one rather than fail the read.
            _logger.LogWarning(exception, "Mail id repoint skipped for {What}", what);
        }
    }
}
