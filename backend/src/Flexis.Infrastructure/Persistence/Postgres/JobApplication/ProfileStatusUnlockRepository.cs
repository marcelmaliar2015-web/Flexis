using System.Text.Json;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class ProfileStatusUnlockRepository : IProfileStatusUnlockRepository
{
    private readonly FlexisDbContext _db;

    public ProfileStatusUnlockRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<ProfileStatusUnlock>> ListForUserAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken)
    {
        return await _db.ProfileStatusUnlocks
            .Where(item => item.UserId == userId && item.ExpiresAt > since)
            .OrderByDescending(item => item.CreatedAt)
            .ToListAsync(cancellationToken);
    }

    public Task<ProfileStatusUnlock?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return _db.ProfileStatusUnlocks.FirstOrDefaultAsync(
            item => item.UserId == userId && item.Id == id,
            cancellationToken);
    }

    public async Task<IReadOnlyList<ProfileStatusUnlock>> ListNeedingSheetWriteAsync(
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        return await _db.ProfileStatusUnlocks
            .Where(item => (item.ExpiresAt > now && item.AppliedAt == null)
                || (item.ExpiresAt <= now && item.RelockedAt == null))
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(ProfileStatusUnlock unlock, CancellationToken cancellationToken)
    {
        await _db.ProfileStatusUnlocks.AddAsync(unlock, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}

/// <summary>
/// Reads active unlocks in its own scope, so the sheet lock can call it from inside any operation without
/// sharing (or racing) the caller's DbContext.
/// </summary>
internal sealed class ProfileStatusUnlockSource : IStatusUnlockSource
{
    private readonly IServiceScopeFactory _scopes;

    public ProfileStatusUnlockSource(IServiceScopeFactory scopes)
    {
        _scopes = scopes;
    }

    public async Task<IReadOnlyList<StatusUnlockRule>> ActiveForSpreadsheetAsync(
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        using var scope = _scopes.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<FlexisDbContext>();
        var now = DateTimeOffset.UtcNow;
        var rows = await (
                from unlock in db.ProfileStatusUnlocks.AsNoTracking()
                join profile in db.JobCatalogItems.AsNoTracking() on unlock.ProfileId equals profile.Id
                where profile.SpreadsheetId == spreadsheetId && unlock.ExpiresAt > now
                select unlock)
            .ToListAsync(cancellationToken);
        return rows
            .Select(unlock => new StatusUnlockRule(
                unlock.Scope,
                ParseKeys(unlock.RowKeysJson),
                unlock.AddedFrom,
                unlock.AddedTo,
                unlock.ExpiresAt))
            .ToArray();
    }

    private static IReadOnlySet<string> ParseKeys(string json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new HashSet<string>();
        }

        try
        {
            return (JsonSerializer.Deserialize<string[]>(json) ?? []).ToHashSet(StringComparer.Ordinal);
        }
        catch (JsonException)
        {
            return new HashSet<string>();
        }
    }
}
