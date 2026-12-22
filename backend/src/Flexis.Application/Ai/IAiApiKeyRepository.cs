using Flexis.Domain.Ai;

namespace Flexis.Application.Ai;

/// <summary>Where a saved key is selected: "Mail Check" or a resume profile title.</summary>
public sealed record AiApiKeyUsage(Guid ApiKeyId, string Feature);

public interface IAiApiKeyRepository
{
    Task<IReadOnlyList<AiApiKey>> ListAsync(Guid userId, CancellationToken cancellationToken);

    Task<AiApiKey?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken);

    Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId, CancellationToken cancellationToken);

    Task<IReadOnlyList<AiApiKeyUsage>> ListUsagesAsync(Guid userId, CancellationToken cancellationToken);

    Task AddAsync(AiApiKey key, CancellationToken cancellationToken);

    void Remove(AiApiKey key);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
