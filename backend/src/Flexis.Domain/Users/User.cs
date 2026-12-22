namespace Flexis.Domain.Users;

/// <summary>
/// A person who signs in. Roles live on group memberships (ADR 061); <see cref="IsSuperAdmin"/> is the only global
/// role. Password, display name, display time zone, notification state and desktop devices stay per user.
/// </summary>
public sealed class User
{
    private User()
    {
        Email = string.Empty;
        DisplayName = string.Empty;
        PasswordHash = string.Empty;
        TimeZoneId = string.Empty;
    }

    public Guid Id { get; private set; }

    public string Email { get; private set; }

    public string DisplayName { get; private set; }

    public bool IsSuperAdmin { get; private set; }

    public string PasswordHash { get; private set; }

    public string TimeZoneId { get; private set; }

    public bool IsActive { get; private set; }

    /// <summary>The group used when a request names none (the last one the user switched to).</summary>
    public Guid? LastGroupId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static User Create(
        string email,
        string displayName,
        string passwordHash,
        bool isSuperAdmin = false)
    {
        return new User
        {
            Id = Guid.NewGuid(),
            Email = email,
            DisplayName = displayName,
            IsSuperAdmin = isSuperAdmin,
            PasswordHash = passwordHash,
            TimeZoneId = string.Empty,
            IsActive = true,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    public void SetDisplayName(string displayName)
    {
        DisplayName = displayName;
    }

    public void SetTimeZoneId(string timeZoneId)
    {
        TimeZoneId = timeZoneId;
    }

    public void SetSuperAdmin(bool isSuperAdmin)
    {
        IsSuperAdmin = isSuperAdmin;
    }

    public void SetActive(bool isActive)
    {
        IsActive = isActive;
    }

    public void SetPasswordHash(string passwordHash)
    {
        PasswordHash = passwordHash;
    }

    public void SetLastGroup(Guid? groupId)
    {
        LastGroupId = groupId;
    }
}
