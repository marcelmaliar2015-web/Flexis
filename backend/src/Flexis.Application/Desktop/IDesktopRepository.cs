using Flexis.Domain.Desktop;

namespace Flexis.Application.Desktop;

public interface IDesktopRepository
{
    Task AddPairingAsync(DesktopPairing pairing, CancellationToken cancellationToken);

    Task<DesktopPairing?> GetPairingByDeviceCodeHashAsync(string deviceCodeHash, CancellationToken cancellationToken);

    Task<DesktopPairing?> GetPairingByUserCodeAsync(string userCode, CancellationToken cancellationToken);

    Task<bool> UserCodeInUseAsync(string userCode, DateTimeOffset now, CancellationToken cancellationToken);

    /// <summary>Deletes pairing requests that ended or expired before <paramref name="before"/>.</summary>
    Task PrunePairingsAsync(DateTimeOffset before, CancellationToken cancellationToken);

    Task AddDeviceAsync(DesktopDevice device, CancellationToken cancellationToken);

    Task<DesktopDevice?> GetDeviceByTokenHashAsync(string tokenHash, CancellationToken cancellationToken);

    Task<DesktopDevice?> GetDeviceAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken);

    /// <summary>Read only: whether the device is still paired (checked on the live stream).</summary>
    Task<bool> IsDeviceActiveAsync(Guid deviceId, CancellationToken cancellationToken);

    Task<IReadOnlyList<DesktopDevice>> ListDevicesAsync(Guid userId, CancellationToken cancellationToken);

    Task AddMailEventAsync(DesktopMailEvent mailEvent, CancellationToken cancellationToken);

    /// <summary>Read only. Events after <paramref name="afterSequence"/>, oldest first.</summary>
    Task<IReadOnlyList<DesktopMailEvent>> ListMailEventsAfterAsync(
        Guid userId,
        long afterSequence,
        int take,
        CancellationToken cancellationToken);

    /// <summary>Read only. Newest events first.</summary>
    Task<IReadOnlyList<DesktopMailEvent>> ListRecentMailEventsAsync(Guid userId, int take, CancellationToken cancellationToken);

    Task<long> GetLatestSequenceAsync(Guid userId, CancellationToken cancellationToken);

    Task PruneMailEventsAsync(DateTimeOffset before, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
