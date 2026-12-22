using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public interface IJobResumeRepository
{
    Task<JobResumeSettings?> GetSettingsByUserIdAsync(Guid userId, CancellationToken cancellationToken);

    Task AddSettingsAsync(JobResumeSettings settings, CancellationToken cancellationToken);

    Task<JobProfileResumeSettings?> GetProfileSettingsAsync(Guid profileId, CancellationToken cancellationToken);

    Task<IReadOnlyList<JobProfileResumeSettings>> ListProfileSettingsByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken);

    Task AddProfileSettingsAsync(JobProfileResumeSettings settings, CancellationToken cancellationToken);

    Task AddGenerationAsync(JobResumeGeneration generation, CancellationToken cancellationToken);

    Task AddGenerationPromptAsync(JobResumeGenerationPrompt prompt, CancellationToken cancellationToken);

    /// <summary>Latest attempt with a saved prompt for one listing, with its prompt.</summary>
    Task<(JobResumeGeneration Generation, JobResumeGenerationPrompt Prompt)?> GetLatestPromptAsync(
        Guid userId,
        Guid profileId,
        string listingKey,
        CancellationToken cancellationToken);

    /// <summary>Drive file id of the prompt file saved with a generation, or null.</summary>
    Task<string?> GetPromptDriveFileIdAsync(Guid generationId, CancellationToken cancellationToken);

    /// <summary>Latest attempt per listing key for one profile.</summary>
    Task<IReadOnlyList<JobResumeGeneration>> ListLatestGenerationsAsync(
        Guid userId,
        Guid profileId,
        CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
