using Flexis.Application.MailCheck;
using Flexis.Domain.MailCheck;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.MailCheck;

internal sealed class MailCheckMessageQuery : IMailCheckMessageQuery
{
    private readonly FlexisDbContext _db;

    public MailCheckMessageQuery(FlexisDbContext db)
    {
        _db = db;
    }

    /// <summary>
    /// Labeled mail only: "missing message" placeholders (label other, nothing known about the mail) are left out.
    /// </summary>
    private IQueryable<MailCheckProcessedMessage> Labeled(Guid userId, Guid? mailboxId)
    {
        var query = _db.MailCheckProcessedMessages.AsNoTracking()
            .Where(item => item.UserId == userId)
            .Where(item => !(item.Label == "other" && item.Subject == "" && item.ReceivedAt == null));
        return mailboxId is { } id ? query.Where(item => item.MailConnectionId == id) : query;
    }

    public async Task<IReadOnlyList<MailStatRow>> ListStatRowsAsync(
        Guid userId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        Guid? mailboxId,
        CancellationToken cancellationToken)
    {
        return await Labeled(userId, mailboxId)
            .Select(item => new { At = item.ReceivedAt ?? item.ProcessedAt, item.Label, item.MailConnectionId })
            .Where(item => item.At >= fromUtc && item.At < toUtc)
            .Select(item => new MailStatRow(item.At, item.Label, item.MailConnectionId))
            .ToListAsync(cancellationToken);
    }

    public async Task<(IReadOnlyList<MailCheckProcessedMessage> Items, int Total)> ListMessagesAsync(
        Guid userId,
        DateTimeOffset fromUtc,
        DateTimeOffset toUtc,
        Guid? mailboxId,
        string? storedLabel,
        string? search,
        int skip,
        int take,
        CancellationToken cancellationToken)
    {
        var query = Labeled(userId, mailboxId)
            .Where(item => (item.ReceivedAt ?? item.ProcessedAt) >= fromUtc && (item.ReceivedAt ?? item.ProcessedAt) < toUtc);
        if (!string.IsNullOrWhiteSpace(storedLabel))
        {
            query = query.Where(item => item.Label == storedLabel);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            var pattern = $"%{search.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
            query = query.Where(item =>
                EF.Functions.ILike(item.Subject, pattern)
                || EF.Functions.ILike(item.FromAddress, pattern)
                || EF.Functions.ILike(item.Snippet, pattern));
        }

        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(item => item.ReceivedAt ?? item.ProcessedAt)
            .Skip(skip)
            .Take(take)
            .ToListAsync(cancellationToken);
        return (items, total);
    }

    public async Task<DateTimeOffset?> FirstRecordedAtAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await Labeled(userId, null)
            .Select(item => (DateTimeOffset?)(item.ReceivedAt ?? item.ProcessedAt))
            .OrderBy(at => at)
            .FirstOrDefaultAsync(cancellationToken);
    }

    public Task<MailCheckProcessedMessage?> GetAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken)
    {
        return _db.MailCheckProcessedMessages.AsNoTracking().FirstOrDefaultAsync(
            item => item.UserId == userId && item.MailConnectionId == mailboxId && item.MessageId == messageId,
            cancellationToken);
    }
}
