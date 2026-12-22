using Flexis.Application.MailCheck;
using Flexis.Domain.MailCheck;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.MailCheck;

internal sealed class MailCheckProcessedMessageRepository : IMailCheckProcessedMessageRepository
{
    private readonly FlexisDbContext _db;

    public MailCheckProcessedMessageRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlySet<string>> FindExistingAsync(
        Guid mailConnectionId,
        IReadOnlyCollection<string> messageIds,
        CancellationToken cancellationToken)
    {
        if (messageIds.Count == 0)
        {
            return new HashSet<string>(StringComparer.Ordinal);
        }

        var found = await _db.MailCheckProcessedMessages
            .Where(item => item.MailConnectionId == mailConnectionId && messageIds.Contains(item.MessageId))
            .Select(item => item.MessageId)
            .ToListAsync(cancellationToken);
        return found.ToHashSet(StringComparer.Ordinal);
    }

    public async Task AddAsync(MailCheckProcessedMessage message, CancellationToken cancellationToken)
    {
        await _db.MailCheckProcessedMessages.AddAsync(message, cancellationToken);
    }

    public Task<MailCheckProcessedMessage?> GetTrackedAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken)
    {
        return _db.MailCheckProcessedMessages.FirstOrDefaultAsync(
            item => item.UserId == userId && item.MailConnectionId == mailboxId && item.MessageId == messageId,
            cancellationToken);
    }

    public async Task<IReadOnlyList<MailCheckProcessedMessage>> ListByMessageIdsAsync(
        Guid userId,
        Guid mailboxId,
        IReadOnlyCollection<string> messageIds,
        CancellationToken cancellationToken)
    {
        if (messageIds.Count == 0)
        {
            return [];
        }

        return await _db.MailCheckProcessedMessages
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.MailConnectionId == mailboxId && messageIds.Contains(item.MessageId))
            .ToListAsync(cancellationToken);
    }

    public async Task UpsertAsync(MailCheckProcessedMessage message, CancellationToken cancellationToken)
    {
        var existing = await _db.MailCheckProcessedMessages
            .FirstOrDefaultAsync(
                item => item.MailConnectionId == message.MailConnectionId && item.MessageId == message.MessageId,
                cancellationToken);
        if (existing is null)
        {
            await AddAsync(message, cancellationToken);
            return;
        }

        existing.UpdateLabel(MailCheckLabelCatalog.Parse(message.Label));
        existing.CopyDescriptionFrom(message);
    }

    public async Task<IReadOnlyList<MailCheckProcessedMessage>> ListWithoutReceivedTimeAsync(
        Guid userId,
        int take,
        CancellationToken cancellationToken)
    {
        return await _db.MailCheckProcessedMessages
            .Where(item => item.UserId == userId && item.ReceivedAt == null && item.Subject != "")
            .OrderByDescending(item => item.ProcessedAt)
            .Take(take)
            .ToListAsync(cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<MailCheckProcessedMessage>> ListPendingJobDetailsAsync(
        Guid userId,
        IReadOnlyCollection<string> labels,
        int take,
        CancellationToken cancellationToken)
    {
        return await _db.MailCheckProcessedMessages
            .Where(item => item.UserId == userId && labels.Contains(item.Label) && item.JobExtractedAt == null)
            .OrderByDescending(item => item.ProcessedAt)
            .Take(take)
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<Guid>> ListUsersWithPendingJobDetailsAsync(
        IReadOnlyCollection<string> labels,
        CancellationToken cancellationToken)
    {
        return await _db.MailCheckProcessedMessages
            .Where(item => labels.Contains(item.Label) && item.JobExtractedAt == null)
            .Select(item => item.UserId)
            .Distinct()
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<MailCheckProcessedMessage>> ListByLabelsAsync(
        Guid userId,
        IReadOnlyCollection<string> labels,
        CancellationToken cancellationToken)
    {
        return await _db.MailCheckProcessedMessages
            .AsNoTracking()
            .Where(item => item.UserId == userId && labels.Contains(item.Label))
            .ToListAsync(cancellationToken);
    }
}
