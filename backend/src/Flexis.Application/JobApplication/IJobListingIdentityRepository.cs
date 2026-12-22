using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public interface IJobListingIdentityRepository
{
    /// <summary>Tracked, so <see cref="JobListingIdentity.Refresh"/> changes are saved.</summary>
    Task<IReadOnlyList<JobListingIdentity>> ListAsync(Guid userId, CancellationToken cancellationToken);

    Task AddAsync(JobListingIdentity identity, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
