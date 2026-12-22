using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobInterviewRepository : IJobInterviewRepository
{
    private readonly FlexisDbContext _db;

    public JobInterviewRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<JobInterview>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.JobInterviews.Where(item => item.UserId == userId).ToListAsync(cancellationToken);
    }

    public Task<JobInterview?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return _db.JobInterviews.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == id, cancellationToken);
    }

    public async Task AddAsync(JobInterview interview, CancellationToken cancellationToken)
    {
        await _db.JobInterviews.AddAsync(interview, cancellationToken);
    }

    public void Remove(JobInterview interview)
    {
        _db.JobInterviews.Remove(interview);
    }

    public async Task<IReadOnlyList<JobInterviewSuggestion>> ListSuggestionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.JobInterviewSuggestions.Where(item => item.UserId == userId).ToListAsync(cancellationToken);
    }

    public Task<JobInterviewSuggestion?> GetSuggestionAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return _db.JobInterviewSuggestions.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == id, cancellationToken);
    }

    public async Task AddSuggestionAsync(JobInterviewSuggestion suggestion, CancellationToken cancellationToken)
    {
        await _db.JobInterviewSuggestions.AddAsync(suggestion, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
