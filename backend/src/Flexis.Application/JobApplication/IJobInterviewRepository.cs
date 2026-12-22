using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public interface IJobInterviewRepository
{
    /// <summary>Tracked.</summary>
    Task<IReadOnlyList<JobInterview>> ListAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobInterview?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken);

    Task AddAsync(JobInterview interview, CancellationToken cancellationToken);

    void Remove(JobInterview interview);

    /// <summary>Tracked.</summary>
    Task<IReadOnlyList<JobInterviewSuggestion>> ListSuggestionsAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobInterviewSuggestion?> GetSuggestionAsync(Guid userId, Guid id, CancellationToken cancellationToken);

    Task AddSuggestionAsync(JobInterviewSuggestion suggestion, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
