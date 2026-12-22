namespace Flexis.Application.Desktop;

/// <param name="MinimumVersion">Oldest app version this server supports; older apps must update first.</param>
public sealed record DesktopInfoDto(
    string Product,
    int ApiVersion,
    string ServerName,
    string? LatestVersion,
    string? MinimumVersion = null);

public sealed record DesktopPairStartRequest(string? DeviceName, string? Platform, string? AppVersion);

/// <param name="ExpiresIn">Seconds.</param>
/// <param name="Interval">Seconds between polls.</param>
public sealed record DesktopPairStartDto(
    string DeviceCode,
    string UserCode,
    string VerificationUri,
    string VerificationUriComplete,
    int ExpiresIn,
    int Interval);

public sealed record DesktopPairPollRequest(string? DeviceCode);

/// <param name="Status">pending, slow_down, denied, expired or approved.</param>
public sealed record DesktopPairPollDto(string Status, string? Token = null, Guid? DeviceId = null, string? UserName = null);

public sealed record DesktopPairingRequestDto(
    string UserCode,
    string DeviceName,
    string Platform,
    string AppVersion,
    string RequestIp,
    DateTimeOffset RequestedAt,
    DateTimeOffset ExpiresAt,
    string Status);

public sealed record DesktopDeviceDto(
    Guid Id,
    string Name,
    string Platform,
    string AppVersion,
    DateTimeOffset CreatedAt,
    DateTimeOffset? LastSeenAt,
    string LastIp,
    bool Online);

public sealed record DesktopLabelDto(string Slug, string Name);

public sealed record DesktopMeDto(
    Guid DeviceId,
    string DeviceName,
    string UserName,
    IReadOnlyList<DesktopLabelDto> Labels,
    IReadOnlyList<string> DefaultLabels,
    string? GroupName = null);

/// <param name="Cursor">The event's position in the stream; pass it as <c>since</c> to continue after it.</param>
/// <param name="Label">Label slug.</param>
/// <param name="OpenUrl">Opens the mail in the Flexis web app.</param>
public sealed record DesktopMailEventDto(
    string Id,
    string Cursor,
    Guid MailboxId,
    string MailboxEmail,
    string MessageId,
    string Label,
    string LabelName,
    string Subject,
    string From,
    DateTimeOffset? ReceivedAt,
    DateTimeOffset LabeledAt,
    string OpenUrl);

public sealed record DesktopRecentDto(IReadOnlyList<DesktopMailEventDto> Items, string Cursor);

/// <summary>Tauri updater "dynamic server" response, plus Flexis fields the app reads from the raw JSON.</summary>
/// <param name="Critical">Install without asking: the release is marked critical, or the running version is below
/// the server's minimum supported version.</param>
/// <param name="Channel">stable or beta.</param>
public sealed record DesktopUpdateDto(
    string Version,
    string Notes,
    string Pub_date,
    string Url,
    string Signature,
    bool Critical,
    string Channel,
    string? MinimumVersion);

public sealed record DesktopReleaseDto(
    string Version,
    string Notes,
    DateTimeOffset PublishedAt,
    string FileName,
    long Size,
    string DownloadUrl,
    string Channel,
    bool Critical);
