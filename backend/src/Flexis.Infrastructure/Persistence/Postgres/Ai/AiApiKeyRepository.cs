using Flexis.Application.Ai;
using Flexis.Domain.Ai;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.Ai;

internal sealed class AiApiKeyRepository : IAiApiKeyRepository
{
    private readonly FlexisDbContext _db;

    public AiApiKeyRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<AiApiKey>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.AiApiKeys
            .Where(item => item.UserId == userId)
            .OrderBy(item => item.Name)
            .ToListAsync(cancellationToken);
    }

    public Task<AiApiKey?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return _db.AiApiKeys.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == id, cancellationToken);
    }

    public Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId, CancellationToken cancellationToken)
    {
        var lowered = name.ToLower();
        return _db.AiApiKeys.AnyAsync(
            item => item.UserId == userId && item.Name.ToLower() == lowered && (excludeId == null || item.Id != excludeId),
            cancellationToken);
    }

    public async Task<IReadOnlyList<AiApiKeyUsage>> ListUsagesAsync(Guid userId, CancellationToken cancellationToken)
    {
        var mail = await _db.MailCheckSettings
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.ApiKeyId != null)
            .Select(item => new AiApiKeyUsage(item.ApiKeyId!.Value, "Mail Check"))
            .ToListAsync(cancellationToken);
        var profiles = await (
                from settings in _db.JobProfileResumeSettings.AsNoTracking()
                join profile in _db.JobCatalogItems.AsNoTracking() on settings.ProfileId equals profile.Id
                where profile.UserId == userId && profile.Kind == JobCatalogKind.Profile && settings.ApiKeyId != null
                orderby profile.Title
                select new { ApiKeyId = settings.ApiKeyId!.Value, profile.Title })
            .ToListAsync(cancellationToken);
        return mail
            .Concat(profiles.Select(item => new AiApiKeyUsage(item.ApiKeyId, $"Resume: {item.Title}")))
            .ToArray();
    }

    public async Task AddAsync(AiApiKey key, CancellationToken cancellationToken)
    {
        await _db.AiApiKeys.AddAsync(key, cancellationToken);
    }

    public void Remove(AiApiKey key)
    {
        _db.AiApiKeys.Remove(key);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
