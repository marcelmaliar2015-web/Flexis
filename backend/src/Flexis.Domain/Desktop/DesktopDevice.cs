namespace Flexis.Domain.Desktop;

/// <summary>
/// A paired Flexis Desktop installation. It signs in with a device token whose SHA-256 hash is
/// <see cref="TokenHash"/>; the token itself is never stored. Revoking ends its access at once.
/// </summary>
public sealed class DesktopDevice
{
    private DesktopDevice()
    {
        Name = string.Empty;
        Platform = string.Empty;
        AppVersion = string.Empty;
        TokenHash = string.Empty;
        LastIp = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Name { get; private set; }

    public string Platform { get; private set; }

    public string AppVersion { get; private set; }

    public string TokenHash { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset? LastSeenAt { get; private set; }

    public string LastIp { get; private set; }

    public DateTimeOffset? RevokedAt { get; private set; }

    public bool IsActive => RevokedAt is null;

    public static DesktopDevice Create(
        Guid userId,
        string name,
        string platform,
        string appVersion,
        string tokenHash,
        string ip,
        DateTimeOffset now) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Name = Clip(name, 100),
        Platform = Clip(platform, 40),
        AppVersion = Clip(appVersion, 40),
        TokenHash = tokenHash,
        CreatedAt = now,
        LastSeenAt = now,
        LastIp = Clip(ip, 64)
    };

    /// <summary>Records a request from the device; returns whether anything changed (callers save sparingly).</summary>
    public bool Touch(DateTimeOffset now, string ip, string? appVersion)
    {
        var changed = false;
        if (LastSeenAt is null || now - LastSeenAt.Value >= TimeSpan.FromMinutes(1))
        {
            LastSeenAt = now;
            changed = true;
        }

        var clippedIp = Clip(ip, 64);
        if (clippedIp.Length > 0 && clippedIp != LastIp)
        {
            LastIp = clippedIp;
            changed = true;
        }

        var version = Clip(appVersion ?? string.Empty, 40);
        if (version.Length > 0 && version != AppVersion)
        {
            AppVersion = version;
            changed = true;
        }

        return changed;
    }

    public void Revoke(DateTimeOffset now) => RevokedAt ??= now;

    private static string Clip(string value, int max)
    {
        var trimmed = (value ?? string.Empty).Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}
