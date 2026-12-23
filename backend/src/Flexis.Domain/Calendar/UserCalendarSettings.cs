namespace Flexis.Domain.Calendar;

/// <summary>A user's calendar view preferences (JSON; the application layer owns the shape and defaults).</summary>
public sealed class UserCalendarSettings
{
    private UserCalendarSettings()
    {
        SettingsJson = "{}";
    }

    public Guid UserId { get; private set; }

    public string SettingsJson { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static UserCalendarSettings Create(Guid userId, DateTimeOffset now) => new() { UserId = userId, UpdatedAt = now };

    public void Set(string settingsJson, DateTimeOffset now)
    {
        SettingsJson = settingsJson;
        UpdatedAt = now;
    }
}
