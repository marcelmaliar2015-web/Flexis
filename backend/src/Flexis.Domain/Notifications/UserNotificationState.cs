namespace Flexis.Domain.Notifications;

/// <summary>
/// What the user did with one notification (read or dismissed). Notifications themselves are worked out from the
/// current state on every request; <see cref="Fingerprint"/> ties this record to one version of a notification, so a
/// changed notification (a new failure, a new count) shows as unread again.
/// </summary>
public sealed class UserNotificationState
{
    private UserNotificationState()
    {
        Key = string.Empty;
        Fingerprint = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Key { get; private set; }

    public string Fingerprint { get; private set; }

    public DateTimeOffset? ReadAt { get; private set; }

    public DateTimeOffset? DismissedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static UserNotificationState Create(Guid userId, string key, string fingerprint, DateTimeOffset now) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Key = Truncate(key, 300),
        Fingerprint = Truncate(fingerprint, 200),
        UpdatedAt = now
    };

    /// <summary>Points the record at the current version; a new version starts unread and not dismissed.</summary>
    public void Track(string fingerprint, DateTimeOffset now)
    {
        var value = Truncate(fingerprint, 200);
        if (value == Fingerprint)
        {
            return;
        }

        Fingerprint = value;
        ReadAt = null;
        DismissedAt = null;
        UpdatedAt = now;
    }

    public void MarkRead(DateTimeOffset now)
    {
        ReadAt ??= now;
        UpdatedAt = now;
    }

    public void Dismiss(DateTimeOffset now)
    {
        ReadAt ??= now;
        DismissedAt = now;
        UpdatedAt = now;
    }

    private static string Truncate(string value, int max) => value.Length > max ? value[..max] : value;
}

/// <summary>Notification categories the user muted (critical notifications still show).</summary>
public sealed class UserNotificationPreferences
{
    private UserNotificationPreferences()
    {
        MutedCategories = string.Empty;
    }

    public Guid UserId { get; private set; }

    /// <summary>Comma-separated category ids.</summary>
    public string MutedCategories { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static UserNotificationPreferences Create(Guid userId, DateTimeOffset now) => new() { UserId = userId, UpdatedAt = now };

    public void SetMuted(IEnumerable<string> categories, DateTimeOffset now)
    {
        MutedCategories = string.Join(',', categories.Select(item => item.Trim()).Where(item => item.Length > 0).Distinct());
        UpdatedAt = now;
    }

    public IReadOnlySet<string> Muted() =>
        MutedCategories.Split(',', StringSplitOptions.RemoveEmptyEntries).ToHashSet(StringComparer.Ordinal);
}
