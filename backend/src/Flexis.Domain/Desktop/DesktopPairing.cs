namespace Flexis.Domain.Desktop;

public enum DesktopPairingStatus
{
    Pending = 0,
    Approved = 1,
    Denied = 2,
    Completed = 3
}

/// <summary>
/// One pairing request from Flexis Desktop (device authorization grant, RFC 8628). The app keeps the secret device
/// code (stored here only as a hash) and shows <see cref="UserCode"/>; a signed-in user approves the code in the web
/// app, then the app's next poll receives the device token once.
/// </summary>
public sealed class DesktopPairing
{
    private DesktopPairing()
    {
        DeviceCodeHash = string.Empty;
        UserCode = string.Empty;
        DeviceName = string.Empty;
        Platform = string.Empty;
        AppVersion = string.Empty;
        RequestIp = string.Empty;
    }

    public Guid Id { get; private set; }

    public string DeviceCodeHash { get; private set; }

    /// <summary>XXXX-XXXX, unambiguous letters and digits.</summary>
    public string UserCode { get; private set; }

    public string DeviceName { get; private set; }

    public string Platform { get; private set; }

    public string AppVersion { get; private set; }

    public string RequestIp { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    public DateTimeOffset? LastPolledAt { get; private set; }

    public DesktopPairingStatus Status { get; private set; }

    public Guid? UserId { get; private set; }

    public DateTimeOffset? DecidedAt { get; private set; }

    public Guid? DeviceId { get; private set; }

    public static DesktopPairing Create(
        string deviceCodeHash,
        string userCode,
        string deviceName,
        string platform,
        string appVersion,
        string requestIp,
        DateTimeOffset now,
        TimeSpan lifetime) => new()
    {
        Id = Guid.NewGuid(),
        DeviceCodeHash = deviceCodeHash,
        UserCode = userCode,
        DeviceName = Clip(deviceName, 100),
        Platform = Clip(platform, 40),
        AppVersion = Clip(appVersion, 40),
        RequestIp = Clip(requestIp, 64),
        CreatedAt = now,
        ExpiresAt = now + lifetime,
        Status = DesktopPairingStatus.Pending
    };

    public bool IsExpired(DateTimeOffset now) => now >= ExpiresAt;

    /// <summary>True when the app polled sooner than <paramref name="interval"/> (it should slow down).</summary>
    public bool PolledTooSoon(DateTimeOffset now, TimeSpan interval)
    {
        var tooSoon = LastPolledAt is { } last && now - last < interval - TimeSpan.FromSeconds(1);
        LastPolledAt = now;
        return tooSoon;
    }

    public void Approve(Guid userId, DateTimeOffset now)
    {
        Status = DesktopPairingStatus.Approved;
        UserId = userId;
        DecidedAt = now;
    }

    public void Deny(Guid userId, DateTimeOffset now)
    {
        Status = DesktopPairingStatus.Denied;
        UserId = userId;
        DecidedAt = now;
    }

    /// <summary>The token went to the app; the code can't be used again.</summary>
    public void Complete(Guid deviceId)
    {
        Status = DesktopPairingStatus.Completed;
        DeviceId = deviceId;
    }

    private static string Clip(string value, int max)
    {
        var trimmed = (value ?? string.Empty).Trim();
        return trimmed.Length <= max ? trimmed : trimmed[..max];
    }
}
