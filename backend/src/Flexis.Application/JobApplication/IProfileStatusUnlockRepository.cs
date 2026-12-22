using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public interface IProfileStatusUnlockRepository
{
    /// <summary>A user's unlocks that are active or ended after <paramref name="since"/>, newest first.</summary>
    Task<IReadOnlyList<ProfileStatusUnlock>> ListForUserAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken);

    Task<ProfileStatusUnlock?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken);

    /// <summary>Unlocks not yet written to the sheet, or ended without the lock put back (all users).</summary>
    Task<IReadOnlyList<ProfileStatusUnlock>> ListNeedingSheetWriteAsync(
        DateTimeOffset now,
        CancellationToken cancellationToken);

    Task AddAsync(ProfileStatusUnlock unlock, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
