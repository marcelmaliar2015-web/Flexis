using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public interface IJobListingCopyRepository
{
    /// <summary>Stores one Update's newly copied rows and drops batches older than a week.</summary>
    Task AddBatchAsync(JobListingCopyBatch batch, CancellationToken cancellationToken);

    /// <summary>Listing keys copied onto the profile by Updates at or after <paramref name="since"/>.</summary>
    Task<IReadOnlySet<string>> ListCopiedKeysSinceAsync(
        Guid userId,
        Guid profileId,
        DateTimeOffset since,
        CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

public interface IJobListingStatusRepository
{
    Task<IReadOnlyList<JobListingStatusState>> ListStatesAsync(
        Guid userId,
        Guid profileId,
        CancellationToken cancellationToken);

    Task AddStateAsync(JobListingStatusState state, CancellationToken cancellationToken);

    Task AddEventAsync(JobListingStatusEvent statusEvent, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobListingStatusEvent>> ListEventsSinceAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
