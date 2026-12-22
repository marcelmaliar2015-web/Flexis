using Flexis.Domain.Google;

namespace Flexis.Application.Google;

public interface IGoogleFallbackGrantRepository
{
    Task<IReadOnlyList<GoogleFallbackGrant>> ListByConnectionIdAsync(
        Guid googleConnectionId,
        CancellationToken cancellationToken);

    Task AddAsync(GoogleFallbackGrant grant, CancellationToken cancellationToken);

    void Remove(GoogleFallbackGrant grant);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
