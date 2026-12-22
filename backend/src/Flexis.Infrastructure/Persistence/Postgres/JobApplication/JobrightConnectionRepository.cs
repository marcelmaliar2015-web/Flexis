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

    public Task<JobrightConnection?> GetAsync(Guid userId, CancellationToken cancellationToken)
    {
        return _db.JobrightConnections.FirstOrDefaultAsync(item => item.UserId == userId, cancellationToken);
    }

    public async Task<IReadOnlyList<JobrightConnection>> ListScheduledAsync(CancellationToken cancellationToken)
    {
        return await _db.JobrightConnections
            .AsNoTracking()
            .Where(item => item.IntervalHours > 0
                && item.SessionProtected != ""
                && item.SessionState == JobrightSessionState.Connected
                && item.SourceId != null
                && item.LocationSheetId != null)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(JobrightConnection connection, CancellationToken cancellationToken)
    {
        await _db.JobrightConnections.AddAsync(connection, cancellationToken);
    }

    public async Task<HashSet<string>> ListSeenJobIdsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var ids = await _db.JobrightSeenJobs
            .AsNoTracking()
            .Where(item => item.UserId == userId)
            .Select(item => item.JobId)
            .ToListAsync(cancellationToken);
        return new HashSet<string>(ids, StringComparer.Ordinal);
    }

    public Task<int> CountSeenJobsAsync(Guid userId, CancellationToken cancellationToken)
    {
        return _db.JobrightSeenJobs.CountAsync(item => item.UserId == userId, cancellationToken);
    }

    public async Task AddSeenJobsAsync(
        Guid userId,
        IReadOnlyCollection<string> jobIds,
        DateTimeOffset seenAt,
        CancellationToken cancellationToken)
    {
        if (jobIds.Count == 0)
        {
            return;
        }

        await _db.JobrightSeenJobs.AddRangeAsync(
            jobIds.Select(jobId => JobrightSeenJob.Create(userId, jobId, seenAt)),
            cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        _db.ChangeTracker.Entries<JobrightSeenJob>().ToList().ForEach(entry => entry.State = EntityState.Detached);
    }

    public Task<int> DeleteSeenJobsAsync(Guid userId, DateTimeOffset? before, CancellationToken cancellationToken)
    {
        var query = _db.JobrightSeenJobs.Where(item => item.UserId == userId);
        if (before is { } cutoff)
        {
            query = query.Where(item => item.SeenAt < cutoff);
        }

        return query.ExecuteDeleteAsync(cancellationToken);
    }

    public async Task AddFetchRunAsync(JobrightFetchRun run, CancellationToken cancellationToken)
    {
        await _db.JobrightFetchRuns.AddAsync(run, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        _db.Entry(run).State = EntityState.Detached;
    }

    public async Task<IReadOnlyList<JobrightFetchRun>> ListFetchRunsAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken)
    {
        return await _db.JobrightFetchRuns
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.FinishedAt >= since)
            .OrderBy(item => item.FinishedAt)
            .ToListAsync(cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
