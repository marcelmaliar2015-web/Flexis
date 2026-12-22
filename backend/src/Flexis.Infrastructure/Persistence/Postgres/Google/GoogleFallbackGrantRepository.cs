using Flexis.Application.Google;
using Flexis.Domain.Google;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres.Google;

internal sealed class GoogleFallbackGrantRepository : IGoogleFallbackGrantRepository
{
    private readonly FlexisDbContext _db;

    public GoogleFallbackGrantRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<GoogleFallbackGrant>> ListByConnectionIdAsync(
        Guid googleConnectionId,
        CancellationToken cancellationToken)
    {
        return await _db.GoogleFallbackGrants
            .Where(grant => grant.GoogleConnectionId == googleConnectionId)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(GoogleFallbackGrant grant, CancellationToken cancellationToken)
    {
        await _db.GoogleFallbackGrants.AddAsync(grant, cancellationToken);
    }

    public void Remove(GoogleFallbackGrant grant)
    {
        _db.GoogleFallbackGrants.Remove(grant);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
