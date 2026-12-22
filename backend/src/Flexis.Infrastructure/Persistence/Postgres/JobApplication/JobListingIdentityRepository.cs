using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobListingIdentityRepository : IJobListingIdentityRepository
{
    private readonly FlexisDbContext _db;

    public JobListingIdentityRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<JobListingIdentity>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.JobListingIdentities
            .Where(item => item.UserId == userId)
            .OrderBy(item => item.Number)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(JobListingIdentity identity, CancellationToken cancellationToken)
    {
        await _db.JobListingIdentities.AddAsync(identity, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
