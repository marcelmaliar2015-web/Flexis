using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Flexis.Infrastructure.Persistence.Postgres;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobResumeRepository : IJobResumeRepository
{
    private readonly FlexisDbContext _db;

    public JobResumeRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public Task<JobResumeSettings?> GetSettingsByUserIdAsync(Guid userId, CancellationToken cancellationToken)
    {
        return _db.JobResumeSettings.FirstOrDefaultAsync(item => item.UserId == userId, cancellationToken);
    }

    public async Task AddSettingsAsync(JobResumeSettings settings, CancellationToken cancellationToken)
    {
        await _db.JobResumeSettings.AddAsync(settings, cancellationToken);
    }

    public Task<JobProfileResumeSettings?> GetProfileSettingsAsync(Guid profileId, CancellationToken cancellationToken)
    {
        return _db.JobProfileResumeSettings.FirstOrDefaultAsync(item => item.ProfileId == profileId, cancellationToken);
    }

    public async Task<IReadOnlyList<JobProfileResumeSettings>> ListProfileSettingsByUserIdAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        return await _db.JobProfileResumeSettings
            .Where(item => _db.JobCatalogItems.Any(catalog => catalog.Id == item.ProfileId && catalog.UserId == userId))
            .ToListAsync(cancellationToken);
    }

    public async Task AddProfileSettingsAsync(JobProfileResumeSettings settings, CancellationToken cancellationToken)
    {
        await _db.JobProfileResumeSettings.AddAsync(settings, cancellationToken);
    }

    public async Task AddGenerationAsync(JobResumeGeneration generation, CancellationToken cancellationToken)
    {
        await _db.JobResumeGenerations.AddAsync(generation, cancellationToken);
    }

    public async Task AddGenerationPromptAsync(JobResumeGenerationPrompt prompt, CancellationToken cancellationToken)
    {
        await _db.JobResumeGenerationPrompts.AddAsync(prompt, cancellationToken);
    }

    public async Task<(JobResumeGeneration Generation, JobResumeGenerationPrompt Prompt)?> GetLatestPromptAsync(
        Guid userId,
        Guid profileId,
        string listingKey,
        CancellationToken cancellationToken)
    {
        var row = await (
                from generation in _db.JobResumeGenerations.AsNoTracking()
                join prompt in _db.JobResumeGenerationPrompts.AsNoTracking() on generation.Id equals prompt.GenerationId
                where generation.UserId == userId && generation.ProfileId == profileId && generation.ListingKey == listingKey
                orderby generation.CreatedAt descending
                select new { generation, prompt })
            .FirstOrDefaultAsync(cancellationToken);
        return row is null ? null : (row.generation, row.prompt);
    }

    public async Task<string?> GetPromptDriveFileIdAsync(Guid generationId, CancellationToken cancellationToken)
    {
        var id = await _db.JobResumeGenerationPrompts
            .AsNoTracking()
            .Where(item => item.GenerationId == generationId)
            .Select(item => item.DriveFileId)
            .FirstOrDefaultAsync(cancellationToken);
        return string.IsNullOrWhiteSpace(id) ? null : id;
    }

    public async Task<IReadOnlyList<JobResumeGeneration>> ListLatestGenerationsAsync(
        Guid userId,
        Guid profileId,
        CancellationToken cancellationToken)
    {
        var rows = await _db.JobResumeGenerations
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.ProfileId == profileId)
            .OrderByDescending(item => item.CreatedAt)
            .Take(5000)
            .ToListAsync(cancellationToken);
        return rows
            .GroupBy(item => item.ListingKey, StringComparer.Ordinal)
            .Select(group => group.First())
            .ToList();
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
