using Flexis.Application.JobApplication.Jobright;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobrightConnectionRepository : IJobrightConnectionRepository
{
    private readonly FlexisDbContext _db;

    public JobrightConnectionRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public Task<JobrightConnection?> GetAsync(Guid userId, CancellationToken cancellationToken) =>
        _db.JobrightConnections.FirstOrDefaultAsync(item => item.UserId == userId, cancellationToken);

    public async Task AddAsync(JobrightConnection connection, CancellationToken cancellationToken) =>
        await _db.JobrightConnections.AddAsync(connection, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}
