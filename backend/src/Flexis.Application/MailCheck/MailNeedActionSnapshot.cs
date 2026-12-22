using System.Collections.Concurrent;

namespace Flexis.Application.MailCheck;

/// <summary>
/// The last live Need action list per user, so the notification bell can mirror the Need action tab without reading
/// the mailbox on every poll. Refreshed whenever the tab loads; dropped when the user acts on a mail in the reader or
/// a mail check finishes, so handled mail leaves the bell on its next poll.
/// </summary>
public static class MailNeedActionSnapshot
{
    public static readonly TimeSpan MaxAge = TimeSpan.FromMinutes(2);

    private static readonly ConcurrentDictionary<Guid, (DateTimeOffset At, IReadOnlyList<MailCheckInboxItemDto> Items)> Snapshots = new();

    public static IReadOnlyList<MailCheckInboxItemDto>? Get(Guid userId, DateTimeOffset now) =>
        Snapshots.TryGetValue(userId, out var entry) && now - entry.At <= MaxAge ? entry.Items : null;

    public static void Set(Guid userId, IReadOnlyList<MailCheckInboxItemDto> items, DateTimeOffset now) =>
        Snapshots[userId] = (now, items);

    public static void Invalidate(Guid userId) => Snapshots.TryRemove(userId, out _);
}
