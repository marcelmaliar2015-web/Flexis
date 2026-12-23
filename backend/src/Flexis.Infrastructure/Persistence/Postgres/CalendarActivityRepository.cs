using Flexis.Application.Calendar;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres;

internal sealed class CalendarActivityRepository : ICalendarActivityRepository
{
    private readonly FlexisDbContext _db;

    public CalendarActivityRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<CalendarJobFetchDto>> ListJobFetchesAsync(
        Guid userId,
        DateTimeOffset from,
        DateTimeOffset to,
        int limit,
        CancellationToken cancellationToken) =>
        await _db.JobFetchRuns
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.Trigger != "preview" && item.StartedAt >= from && item.StartedAt < to)
            .OrderBy(item => item.StartedAt)
            .Take(limit)
            .Select(item => new CalendarJobFetchDto(
                item.Id, item.StartedAt, item.FinishedAt, item.FeedName, item.Trigger, item.Status, item.Read, item.Added))
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<CalendarResumeDto>> ListResumesAsync(
        Guid userId,
        DateTimeOffset from,
        DateTimeOffset to,
        int limit,
        CancellationToken cancellationToken) =>
        await _db.JobResumeGenerations
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.CreatedAt >= from && item.CreatedAt < to)
            .OrderBy(item => item.CreatedAt)
            .Take(limit)
            .Select(item => new CalendarResumeDto(
                item.Id, item.CreatedAt, item.ProfileId, item.CompanyName, item.Position, item.Succeeded, item.Url))
            .ToListAsync(cancellationToken);
}
