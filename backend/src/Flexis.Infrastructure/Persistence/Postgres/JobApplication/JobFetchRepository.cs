using Flexis.Application.JobApplication.Fetch;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobFetchRepository : IJobFetchRepository
{
    private readonly FlexisDbContext _db;

    public JobFetchRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<JobFetchPreset>> ListPresetsAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchPresets.Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public Task<JobFetchPreset?> GetPresetAsync(Guid userId, Guid presetId, CancellationToken cancellationToken) =>
        _db.JobFetchPresets.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == presetId, cancellationToken);

    public async Task AddPresetAsync(JobFetchPreset preset, CancellationToken cancellationToken) =>
        await _db.JobFetchPresets.AddAsync(preset, cancellationToken);

    public void RemovePreset(JobFetchPreset preset) => _db.JobFetchPresets.Remove(preset);

    public async Task<IReadOnlyList<JobFetchFeed>> ListFeedsAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchFeeds.Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public Task<JobFetchFeed?> GetFeedAsync(Guid userId, Guid feedId, CancellationToken cancellationToken) =>
        _db.JobFetchFeeds.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == feedId, cancellationToken);

    public async Task<IReadOnlyList<JobFetchFeed>> ListScheduledFeedsAsync(CancellationToken cancellationToken) =>
        await _db.JobFetchFeeds
            .AsNoTracking()
            .Where(item => item.Enabled && item.IntervalHours > 0 && item.SourceId != null && item.LocationSheetId != null)
            .ToListAsync(cancellationToken);

    public async Task AddFeedAsync(JobFetchFeed feed, CancellationToken cancellationToken) =>
        await _db.JobFetchFeeds.AddAsync(feed, cancellationToken);

    public void RemoveFeed(JobFetchFeed feed) => _db.JobFetchFeeds.Remove(feed);

    public async Task<IReadOnlyList<JobFetchBoard>> ListBoardsAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchBoards.Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public Task<JobFetchBoard?> GetBoardAsync(Guid userId, Guid boardId, CancellationToken cancellationToken) =>
        _db.JobFetchBoards.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == boardId, cancellationToken);

    public async Task AddBoardAsync(JobFetchBoard board, CancellationToken cancellationToken) =>
        await _db.JobFetchBoards.AddAsync(board, cancellationToken);

    public void RemoveBoard(JobFetchBoard board) => _db.JobFetchBoards.Remove(board);

    public async Task<Dictionary<string, JobFetchBoardProbe>> ListProbesAsync(Guid userId, IReadOnlyCollection<string> keys, CancellationToken cancellationToken)
    {
        if (keys.Count == 0)
        {
            return new Dictionary<string, JobFetchBoardProbe>(StringComparer.Ordinal);
        }

        var wanted = keys.ToArray();
        var probes = await _db.JobFetchBoardProbes
            .Where(item => item.UserId == userId && wanted.Contains(item.Key))
            .ToListAsync(cancellationToken);
        return probes.ToDictionary(item => item.Key, StringComparer.Ordinal);
    }

    public async Task AddProbeAsync(JobFetchBoardProbe probe, CancellationToken cancellationToken) =>
        await _db.JobFetchBoardProbes.AddAsync(probe, cancellationToken);

    public Task<JobFetchBoardProbe?> NextPendingProbeAsync(CancellationToken cancellationToken) =>
        _db.JobFetchBoardProbes
            .Where(item => item.CheckedAt == null)
            .OrderBy(item => item.QueuedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public async Task<IReadOnlyList<JobFetchBoardProbe>> ListAllProbesAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchBoardProbes.AsNoTracking().Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public async Task<Dictionary<Guid, JobFetchBoardFeedStat>> ListBoardFeedStatsAsync(Guid feedId, CancellationToken cancellationToken) =>
        await _db.JobFetchBoardFeedStats.Where(item => item.FeedId == feedId).ToDictionaryAsync(item => item.BoardId, cancellationToken);

    public async Task AddBoardFeedStatAsync(JobFetchBoardFeedStat stat, CancellationToken cancellationToken) =>
        await _db.JobFetchBoardFeedStats.AddAsync(stat, cancellationToken);

    public async Task<IReadOnlyList<JobFetchBoardFeedStat>> ListAllBoardFeedStatsAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchBoardFeedStats.AsNoTracking().Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public async Task AddAddedJobsAsync(IReadOnlyCollection<JobFetchAddedJob> jobs, CancellationToken cancellationToken)
    {
        if (jobs.Count == 0)
        {
            return;
        }

        await _db.JobFetchAddedJobs.AddRangeAsync(jobs, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<JobFetchAddedJob>> ListAddedJobsAsync(Guid userId, DateTimeOffset since, CancellationToken cancellationToken) =>
        await _db.JobFetchAddedJobs.AsNoTracking().Where(item => item.UserId == userId && item.AddedAt >= since).ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<(string Link, string Company)>> ListKnownLinksAsync(Guid userId, CancellationToken cancellationToken)
    {
        var rows = await _db.JobListingProjections
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.Link != "")
            .Select(item => new { item.Link, item.CompanyName })
            .Distinct()
            .ToListAsync(cancellationToken);
        return rows.Select(row => (row.Link, row.CompanyName)).ToArray();
    }

    public async Task<HashSet<string>> ListHistoryKeysAsync(Guid feedId, CancellationToken cancellationToken)
    {
        var keys = await _db.JobFetchHistory.AsNoTracking().Where(item => item.FeedId == feedId).Select(item => item.Key).ToListAsync(cancellationToken);
        return new HashSet<string>(keys, StringComparer.Ordinal);
    }

    public Task<int> CountHistoryAsync(Guid feedId, CancellationToken cancellationToken) =>
        _db.JobFetchHistory.CountAsync(item => item.FeedId == feedId, cancellationToken);

    public async Task<Dictionary<Guid, int>> CountHistoryByFeedAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.JobFetchHistory
            .Where(item => item.UserId == userId)
            .GroupBy(item => item.FeedId)
            .Select(group => new { group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.Key, item => item.Count, cancellationToken);

    public async Task AddHistoryAsync(Guid userId, Guid feedId, IReadOnlyCollection<string> keys, DateTimeOffset seenAt, CancellationToken cancellationToken)
    {
        if (keys.Count == 0)
        {
            return;
        }

        var wanted = keys
            .Select(key => key.Length > JobFetchHistoryEntry.MaxKeyLength ? key[..JobFetchHistoryEntry.MaxKeyLength] : key)
            .Distinct(StringComparer.Ordinal)
            .ToArray();
        var known = await _db.JobFetchHistory
            .AsNoTracking()
            .Where(item => item.FeedId == feedId && wanted.Contains(item.Key))
            .Select(item => item.Key)
            .ToListAsync(cancellationToken);
        var fresh = wanted.Except(known, StringComparer.Ordinal).Select(key => JobFetchHistoryEntry.Create(userId, feedId, key, seenAt)).ToArray();
        if (fresh.Length == 0)
        {
            return;
        }

        await _db.JobFetchHistory.AddRangeAsync(fresh, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        foreach (var entry in fresh)
        {
            _db.Entry(entry).State = EntityState.Detached;
        }
    }

    public Task<int> DeleteHistoryAsync(Guid feedId, DateTimeOffset? before, CancellationToken cancellationToken)
    {
        var query = _db.JobFetchHistory.Where(item => item.FeedId == feedId);
        if (before is { } cutoff)
        {
            query = query.Where(item => item.SeenAt < cutoff);
        }

        return query.ExecuteDeleteAsync(cancellationToken);
    }

    public async Task AddRunAsync(JobFetchRun run, CancellationToken cancellationToken)
    {
        await _db.JobFetchRuns.AddAsync(run, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        _db.Entry(run).State = EntityState.Detached;
    }

    public async Task<IReadOnlyList<JobFetchRun>> ListRunsAsync(Guid userId, Guid? feedId, DateTimeOffset since, int limit, CancellationToken cancellationToken)
    {
        var query = _db.JobFetchRuns.AsNoTracking().Where(item => item.UserId == userId && item.FinishedAt >= since);
        if (feedId is { } id)
        {
            query = query.Where(item => item.FeedId == id);
        }

        return await query.OrderByDescending(item => item.FinishedAt).Take(limit).ToListAsync(cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}
