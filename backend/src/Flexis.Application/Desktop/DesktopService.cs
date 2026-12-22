using Flexis.Application.Common;
using Flexis.Application.Groups;
using Flexis.Application.MailCheck;
using Flexis.Application.Users;
using Flexis.Domain.Desktop;

namespace Flexis.Application.Desktop;

/// <summary>
/// Flexis Desktop on the server side (ADR 060): pairing (device authorization grant), paired devices, the mail events
/// the app turns into notifications, and published app versions for install and update.
/// </summary>
public sealed class DesktopService
{
    public const int ApiVersion = 1;
    public static readonly string[] DefaultLabels = ["schedule", "availability"];
    public static readonly TimeSpan PairingLifetime = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan PollInterval = TimeSpan.FromSeconds(5);
    public static readonly TimeSpan OnlineWindow = TimeSpan.FromMinutes(2);
    private static readonly TimeSpan MailEventRetention = TimeSpan.FromDays(30);

    private readonly IDesktopRepository _repository;
    private readonly IDesktopReleaseStore _releases;
    private readonly IUserRepository _users;
    private readonly IGroupRepository _groups;

    public DesktopService(IDesktopRepository repository, IDesktopReleaseStore releases, IUserRepository users, IGroupRepository groups)
    {
        _repository = repository;
        _releases = releases;
        _users = users;
        _groups = groups;
    }

    public async Task<DesktopInfoDto> GetInfoAsync(
        string serverName,
        string? minimumVersion,
        CancellationToken cancellationToken)
    {
        var latest = (await _releases.ListAsync(cancellationToken)).FirstOrDefault(release => release.Channel == "stable");
        return new DesktopInfoDto("Flexis", ApiVersion, serverName, latest?.Version, CleanMinimum(minimumVersion));
    }

    // ---- Pairing -------------------------------------------------------------------------------------------------

    public async Task<DesktopPairStartDto> StartPairingAsync(
        DesktopPairStartRequest request,
        string requestIp,
        string baseUrl,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        await _repository.PrunePairingsAsync(now - TimeSpan.FromDays(1), cancellationToken);

        var userCode = DesktopSecrets.NewUserCode();
        for (var attempt = 0; attempt < 5 && await _repository.UserCodeInUseAsync(userCode, now, cancellationToken); attempt++)
        {
            userCode = DesktopSecrets.NewUserCode();
        }

        var deviceCode = DesktopSecrets.NewDeviceCode();
        var name = string.IsNullOrWhiteSpace(request.DeviceName) ? "Flexis Desktop" : request.DeviceName;
        await _repository.AddPairingAsync(
            DesktopPairing.Create(
                DesktopSecrets.Hash(deviceCode),
                userCode,
                name,
                request.Platform ?? string.Empty,
                request.AppVersion ?? string.Empty,
                requestIp,
                now,
                PairingLifetime),
            cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);

        var verification = $"{baseUrl}/devices/pair";
        return new DesktopPairStartDto(
            deviceCode,
            userCode,
            verification,
            $"{verification}?code={Uri.EscapeDataString(userCode)}",
            (int)PairingLifetime.TotalSeconds,
            (int)PollInterval.TotalSeconds);
    }

    public async Task<DesktopPairPollDto> PollPairingAsync(
        DesktopPairPollRequest request,
        string requestIp,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var pairing = string.IsNullOrWhiteSpace(request.DeviceCode)
            ? null
            : await _repository.GetPairingByDeviceCodeHashAsync(DesktopSecrets.Hash(request.DeviceCode), cancellationToken);
        if (pairing is null || pairing.Status == DesktopPairingStatus.Completed)
        {
            return new DesktopPairPollDto("expired");
        }

        if (pairing.Status == DesktopPairingStatus.Denied)
        {
            return new DesktopPairPollDto("denied");
        }

        if (pairing.Status == DesktopPairingStatus.Pending)
        {
            if (pairing.IsExpired(now))
            {
                return new DesktopPairPollDto("expired");
            }

            var tooSoon = pairing.PolledTooSoon(now, PollInterval);
            await _repository.SaveChangesAsync(cancellationToken);
            return new DesktopPairPollDto(tooSoon ? "slow_down" : "pending");
        }

        // Approved: hand out the device token exactly once.
        var userId = pairing.UserId!.Value;
        var token = DesktopSecrets.NewDeviceToken();
        var device = DesktopDevice.Create(
            userId,
            pairing.DeviceName,
            pairing.Platform,
            pairing.AppVersion,
            DesktopSecrets.Hash(token),
            requestIp,
            now);
        await _repository.AddDeviceAsync(device, cancellationToken);
        pairing.Complete(device.Id);
        await _repository.SaveChangesAsync(cancellationToken);
        var user = await _users.GetByIdAsync(userId, cancellationToken);
        return new DesktopPairPollDto("approved", token, device.Id, UserName(user));
    }

    public async Task<DesktopPairingRequestDto> GetPairingRequestAsync(string userCode, CancellationToken cancellationToken)
    {
        var pairing = await FindPairingAsync(userCode, cancellationToken);
        return ToDto(pairing, DateTimeOffset.UtcNow);
    }

    public async Task<DesktopPairingRequestDto> DecidePairingAsync(
        Guid userId,
        string userCode,
        bool approve,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var pairing = await FindPairingAsync(userCode, cancellationToken);
        if (pairing.Status != DesktopPairingStatus.Pending)
        {
            throw new ValidationFailedException("This code was already used. Start pairing again in Flexis Desktop.");
        }

        if (pairing.IsExpired(now))
        {
            throw new ValidationFailedException("This code has expired. Start pairing again in Flexis Desktop.");
        }

        if (approve)
        {
            pairing.Approve(userId, now);
        }
        else
        {
            pairing.Deny(userId, now);
        }

        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(pairing, now);
    }

    private async Task<DesktopPairing> FindPairingAsync(string userCode, CancellationToken cancellationToken)
    {
        var code = DesktopSecrets.NormalizeUserCode(userCode);
        return (code.Length == 9 ? await _repository.GetPairingByUserCodeAsync(code, cancellationToken) : null)
            ?? throw new NotFoundException("No pairing request has this code. Check the code shown in Flexis Desktop.");
    }

    private static DesktopPairingRequestDto ToDto(DesktopPairing pairing, DateTimeOffset now) => new(
        pairing.UserCode,
        pairing.DeviceName,
        pairing.Platform,
        pairing.AppVersion,
        pairing.RequestIp,
        pairing.CreatedAt,
        pairing.ExpiresAt,
        pairing.Status switch
        {
            DesktopPairingStatus.Pending when pairing.IsExpired(now) => "expired",
            DesktopPairingStatus.Pending => "pending",
            DesktopPairingStatus.Denied => "denied",
            _ => "approved"
        });

    // ---- Devices -------------------------------------------------------------------------------------------------

    /// <summary>The paired device for a device token, or null (unknown, revoked, or its user is disabled).</summary>
    public async Task<DesktopDevice?> AuthenticateAsync(
        string token,
        string requestIp,
        string? appVersion,
        CancellationToken cancellationToken)
    {
        if (!token.StartsWith(DesktopSecrets.DeviceTokenPrefix, StringComparison.Ordinal))
        {
            return null;
        }

        var device = await _repository.GetDeviceByTokenHashAsync(DesktopSecrets.Hash(token), cancellationToken);
        if (device is null || !device.IsActive)
        {
            return null;
        }

        var user = await _users.GetByIdAsync(device.UserId, cancellationToken);
        if (user is null || !user.IsActive)
        {
            return null;
        }

        if (device.Touch(DateTimeOffset.UtcNow, requestIp, appVersion))
        {
            await _repository.SaveChangesAsync(cancellationToken);
        }

        return device;
    }

    public async Task<IReadOnlyList<DesktopDeviceDto>> ListDevicesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        return (await _repository.ListDevicesAsync(userId, cancellationToken))
            .Where(device => device.IsActive)
            .OrderByDescending(device => device.LastSeenAt ?? device.CreatedAt)
            .Select(device => new DesktopDeviceDto(
                device.Id,
                device.Name,
                device.Platform,
                device.AppVersion,
                device.CreatedAt,
                device.LastSeenAt,
                device.LastIp,
                device.LastSeenAt is { } seen && now - seen <= OnlineWindow))
            .ToList();
    }

    public async Task RevokeDeviceAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken)
    {
        var device = await _repository.GetDeviceAsync(userId, deviceId, cancellationToken)
            ?? throw new NotFoundException("Device was not found.");
        device.Revoke(DateTimeOffset.UtcNow);
        await _repository.SaveChangesAsync(cancellationToken);
    }

    public Task<bool> IsDeviceActiveAsync(Guid deviceId, CancellationToken cancellationToken) =>
        _repository.IsDeviceActiveAsync(deviceId, cancellationToken);

    /// <summary>Keeps "last seen" current while the live stream is open.</summary>
    public async Task TouchDeviceAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken)
    {
        var device = await _repository.GetDeviceAsync(userId, deviceId, cancellationToken);
        if (device is not null && device.Touch(DateTimeOffset.UtcNow, string.Empty, null))
        {
            await _repository.SaveChangesAsync(cancellationToken);
        }
    }

    public async Task<DesktopMeDto> GetMeAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken)
    {
        var device = await _repository.GetDeviceAsync(userId, deviceId, cancellationToken)
            ?? throw new NotFoundException("Device was not found.");
        var user = await _users.GetByIdAsync(userId, cancellationToken);
        return new DesktopMeDto(
            device.Id,
            device.Name,
            UserName(user),
            MailCheckLabelCatalog.All
                .Select(label => new DesktopLabelDto(MailCheckLabelCatalog.SlugFor(label), MailCheckLabelCatalog.NameFor(label)))
                .ToList(),
            DefaultLabels,
            await GroupNameAsync(userId, user?.LastGroupId, cancellationToken));
    }

    /// <summary>The user's current group (last used), plus "+N" when they belong to more groups.</summary>
    private async Task<string?> GroupNameAsync(Guid userId, Guid? lastGroupId, CancellationToken cancellationToken)
    {
        var memberships = await _groups.ListMembershipsForUserAsync(userId, cancellationToken);
        if (memberships.Count == 0)
        {
            return null;
        }

        var primary = memberships.FirstOrDefault(m => m.GroupId == lastGroupId) ?? memberships[0];
        var group = await _groups.GetAsync(primary.GroupId, cancellationToken);
        if (group is null)
        {
            return null;
        }

        return memberships.Count > 1 ? $"{group.Name} +{memberships.Count - 1}" : group.Name;
    }

    // ---- Mail events ---------------------------------------------------------------------------------------------

    /// <summary>
    /// Queues an event for the live stream; saved with the caller's unit of work. <paramref name="groupId"/> owns the
    /// mailbox; every member's devices with Mail Check access receive it (ADR 061).
    /// </summary>
    public Task RecordMailEventAsync(
        Guid groupId,
        Guid mailConnectionId,
        string mailboxEmail,
        string messageId,
        Flexis.Domain.MailCheck.MailCheckLabel label,
        string subject,
        string fromAddress,
        DateTimeOffset? receivedAt,
        CancellationToken cancellationToken)
    {
        return _repository.AddMailEventAsync(
            DesktopMailEvent.Create(
                groupId,
                mailConnectionId,
                mailboxEmail,
                messageId,
                MailCheckLabelCatalog.SlugFor(label),
                subject,
                fromAddress,
                receivedAt,
                DateTimeOffset.UtcNow),
            cancellationToken);
    }

    /// <param name="groupIds">The device user's groups where they can view Mail Check.</param>
    public async Task<DesktopRecentDto> GetRecentAsync(
        IReadOnlyCollection<Guid> groupIds,
        int take,
        string baseUrl,
        CancellationToken cancellationToken)
    {
        await _repository.PruneMailEventsAsync(DateTimeOffset.UtcNow - MailEventRetention, cancellationToken);
        var items = await _repository.ListRecentMailEventsAsync(groupIds, Math.Clamp(take, 1, 100), cancellationToken);
        var latest = await _repository.GetLatestSequenceAsync(groupIds, cancellationToken);
        return new DesktopRecentDto(items.Select(item => ToDto(item, baseUrl)).ToList(), latest.ToString());
    }

    public Task<long> GetLatestSequenceAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken) =>
        _repository.GetLatestSequenceAsync(groupIds, cancellationToken);

    public async Task<IReadOnlyList<DesktopMailEventDto>> ListEventsAfterAsync(
        IReadOnlyCollection<Guid> groupIds,
        long after,
        int take,
        string baseUrl,
        CancellationToken cancellationToken)
    {
        return (await _repository.ListMailEventsAfterAsync(groupIds, after, take, cancellationToken))
            .Select(item => ToDto(item, baseUrl))
            .ToList();
    }

    /// <summary>A cursor from the app: a sequence number. Anything else starts from now.</summary>
    public static long? ParseCursor(string? cursor) =>
        long.TryParse(cursor, out var value) && value >= 0 ? value : null;

    private static DesktopMailEventDto ToDto(DesktopMailEvent item, string baseUrl)
    {
        var label = MailCheckLabelCatalog.ParseSlug(item.Label);
        return new DesktopMailEventDto(
            item.Sequence.ToString(),
            item.Sequence.ToString(),
            item.MailConnectionId,
            item.MailboxEmail,
            item.MessageId,
            item.Label,
            label is { } known ? MailCheckLabelCatalog.NameFor(known) : item.Label,
            item.Subject,
            item.FromAddress,
            item.ReceivedAt,
            item.CreatedAt,
            $"{baseUrl}/mail-check?group={item.UserId}&mailbox={item.MailConnectionId}&message={Uri.EscapeDataString(item.MessageId)}");
    }

    // ---- Releases ------------------------------------------------------------------------------------------------

    public async Task<IReadOnlyList<DesktopReleaseDto>> ListReleasesAsync(string baseUrl, CancellationToken cancellationToken)
    {
        return (await _releases.ListAsync(cancellationToken))
            .Select(release => new DesktopReleaseDto(
                release.Version,
                release.Notes,
                release.PublishedAt,
                release.FileName,
                release.Size,
                DownloadUrl(baseUrl, release),
                release.Channel,
                release.Critical))
            .ToList();
    }

    /// <summary>
    /// The update to offer, or null. Rules (ADR 060, Versioning): never a downgrade; stable installs only get stable
    /// releases, a pre-release install (beta channel) gets the newest of either; the update is critical when any
    /// release newer than the running one is critical, or the running version is below <paramref name="minimumVersion"/>.
    /// </summary>
    public async Task<DesktopUpdateDto?> CheckUpdateAsync(
        string currentVersion,
        string baseUrl,
        string? minimumVersion,
        CancellationToken cancellationToken)
    {
        if (!DesktopVersions.TryParse(currentVersion, out var running))
        {
            return null;
        }

        var beta = running.Pre.Length > 0;
        var newer = (await _releases.ListAsync(cancellationToken))
            .Where(release => (beta || release.Channel == "stable")
                && DesktopVersions.Compare(release.Version, currentVersion) > 0)
            .ToList();
        var latest = newer.FirstOrDefault();
        if (latest is null)
        {
            return null;
        }

        var minimum = CleanMinimum(minimumVersion);
        var critical = newer.Any(release => release.Critical)
            || (minimum is not null && DesktopVersions.Compare(currentVersion, minimum) < 0);
        return new DesktopUpdateDto(
            latest.Version,
            latest.Notes,
            latest.PublishedAt.UtcDateTime.ToString("yyyy-MM-ddTHH:mm:ssZ"),
            DownloadUrl(baseUrl, latest),
            latest.Signature,
            critical,
            latest.Channel,
            minimum);
    }

    private static string? CleanMinimum(string? minimumVersion) =>
        DesktopVersions.IsValid(minimumVersion) ? minimumVersion!.Trim().TrimStart('v', 'V') : null;

    /// <summary>The newest stable installer (new installs never get a pre-release).</summary>
    public async Task<string?> LatestDownloadUrlAsync(string baseUrl, CancellationToken cancellationToken)
    {
        var latest = (await _releases.ListAsync(cancellationToken)).FirstOrDefault(release => release.Channel == "stable");
        return latest is null ? null : DownloadUrl(baseUrl, latest);
    }

    public async Task PublishAsync(
        string version,
        string notes,
        string fileName,
        Stream installer,
        string signature,
        bool critical,
        CancellationToken cancellationToken)
    {
        if (!DesktopVersions.IsValid(version))
        {
            throw new ValidationFailedException("Version must look like 1.2.3.");
        }

        if (string.IsNullOrWhiteSpace(signature))
        {
            throw new ValidationFailedException("The updater signature is required.");
        }

        if (!fileName.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
        {
            throw new ValidationFailedException("The installer must be the Windows setup .exe.");
        }

        var clean = version.Trim().TrimStart('v', 'V');
        var existing = (await _releases.ListAsync(cancellationToken)).FirstOrDefault(release => release.Version == clean);
        if (existing is not null && existing.Signature != signature.Trim())
        {
            // A version number is published once; a different build needs a new number.
            throw new ValidationFailedException($"Version {clean} is already published with a different build. Release a new version instead.");
        }

        await _releases.SaveAsync(clean, notes, fileName, installer, signature.Trim(), critical, cancellationToken);
    }

    public Stream? OpenInstaller(string version, string fileName) => _releases.OpenInstaller(version, fileName);

    private static string DownloadUrl(string baseUrl, DesktopRelease release) =>
        $"{baseUrl}/api/desktop/releases/{Uri.EscapeDataString(release.Version)}/{Uri.EscapeDataString(release.FileName)}";

    private static string UserName(Flexis.Domain.Users.User? user) =>
        user is null ? string.Empty : user.DisplayName.Length > 0 ? user.DisplayName : user.Email;
}
