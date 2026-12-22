using Flexis.Domain.Notifications;

namespace Flexis.Application.Notifications;

/// <param name="Severity">"critical", "warning", "info" or "success".</param>
/// <param name="At">When it happened, or for an upcoming interview when it starts.</param>
/// <param name="Link">An in-app path such as "/job-application?tab=interviews".</param>
public sealed record NotificationDto(
    string Key,
    string Fingerprint,
    string Category,
    string Severity,
    string Title,
    string Detail,
    DateTimeOffset At,
    string Link,
    string Action,
    bool Read);

public sealed record NotificationCategoryDto(string Id, string Label, string Description, bool Muted);

/// <param name="Unavailable">Sources that could not be checked this time (their notifications are missing).</param>
public sealed record NotificationBoardDto(
    IReadOnlyList<NotificationDto> Items,
    int Unread,
    IReadOnlyList<NotificationCategoryDto> Categories,
    IReadOnlyList<string> Unavailable,
    DateTimeOffset CheckedAt);

public sealed record NotificationRef(string Key, string Fingerprint);

/// <param name="Items">Notifications to mark; null = every notification currently shown.</param>
public sealed record NotificationMarkRequest(IReadOnlyList<NotificationRef>? Items);

public sealed record NotificationPreferencesRequest(IReadOnlyList<string> Muted);

public interface IUserNotificationRepository
{
    /// <summary>Tracked.</summary>
    Task<IReadOnlyList<UserNotificationState>> ListStatesAsync(Guid userId, CancellationToken cancellationToken);

    Task AddStateAsync(UserNotificationState state, CancellationToken cancellationToken);

    /// <summary>Tracked.</summary>
    Task<UserNotificationPreferences?> GetPreferencesAsync(Guid userId, CancellationToken cancellationToken);

    Task AddPreferencesAsync(UserNotificationPreferences preferences, CancellationToken cancellationToken);

    /// <summary>Drops records for notifications that no longer exist and were last touched before <paramref name="before"/>.</summary>
    Task PruneAsync(Guid userId, IReadOnlyCollection<string> liveKeys, DateTimeOffset before, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
