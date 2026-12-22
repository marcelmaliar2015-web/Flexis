using Flexis.Application.Ai;
using Flexis.Domain.Ai;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Ai;

internal sealed class AiUsageEventConfiguration : IEntityTypeConfiguration<AiUsageEvent>
{
    public void Configure(EntityTypeBuilder<AiUsageEvent> builder)
    {
        builder.ToTable("ai_usage_events");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.ApiKeyName).IsRequired().HasMaxLength(200);
        builder.Property(item => item.Provider).IsRequired().HasMaxLength(20);
        builder.Property(item => item.Model).IsRequired().HasMaxLength(120);
        builder.Property(item => item.Feature).IsRequired().HasMaxLength(40);
        builder.Property(item => item.Purpose).IsRequired().HasMaxLength(120);
        builder.Property(item => item.ProfileName).IsRequired().HasMaxLength(200);
        builder.Property(item => item.Subject).IsRequired().HasMaxLength(AiUsageEvent.MaxSubjectLength);
        builder.Property(item => item.CostUsd).HasPrecision(18, 8);
        builder.HasIndex(item => new { item.UserId, item.OccurredAt });
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class AiUsageRepository : IAiUsageRepository
{
    private readonly FlexisDbContext _db;

    public AiUsageRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task AddAsync(AiUsageEvent item, CancellationToken cancellationToken)
    {
        await _db.AiUsageEvents.AddAsync(item, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);

    public async Task<IReadOnlyList<AiUsageSlim>> ListSlimAsync(
        Guid userId,
        AiUsageFilter filter,
        CancellationToken cancellationToken)
    {
        return await Filtered(userId, filter)
            .Select(item => new AiUsageSlim(
                item.OccurredAt,
                item.ApiKeyId,
                item.ApiKeyName,
                item.Provider,
                item.Model,
                item.Feature,
                item.Purpose,
                item.ProfileId,
                item.ProfileName,
                item.Calls,
                item.InputTokens,
                item.OutputTokens,
                item.CostUsd))
            .ToListAsync(cancellationToken);
    }

    public async Task<AiUsageTotalsDto> TotalsAsync(
        Guid userId,
        AiUsageFilter filter,
        DateTimeOffset? since,
        CancellationToken cancellationToken)
    {
        // Same key/feature/purpose/model/profile filters, but over a fixed window instead of the chosen period.
        var query = Filtered(userId, filter with { From = since, To = null, Query = null });
        return await SumAsync(query, cancellationToken);
    }

    public async Task<IReadOnlyDictionary<Guid, decimal>> SpendByKeySinceAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken)
    {
        var rows = await _db.AiUsageEvents
            .AsNoTracking()
            .Where(item => item.UserId == userId && item.ApiKeyId != null && item.OccurredAt >= since)
            .GroupBy(item => item.ApiKeyId!.Value)
            .Select(group => new { group.Key, Cost = group.Sum(item => item.CostUsd) })
            .ToListAsync(cancellationToken);
        return rows.ToDictionary(row => row.Key, row => row.Cost);
    }

    public Task<DateTimeOffset?> FirstAtAsync(Guid userId, CancellationToken cancellationToken)
    {
        return _db.AiUsageEvents
            .AsNoTracking()
            .Where(item => item.UserId == userId)
            .MinAsync(item => (DateTimeOffset?)item.OccurredAt, cancellationToken);
    }

    public async Task<IReadOnlyList<(Guid? Id, string Name, string Provider)>> ListKeysUsedAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var rows = await _db.AiUsageEvents
            .AsNoTracking()
            .Where(item => item.UserId == userId)
            .GroupBy(item => item.ApiKeyId)
            .Select(group => new
            {
                group.Key,
                Name = group.Max(item => item.ApiKeyName),
                Provider = group.Max(item => item.Provider),
            })
            .ToListAsync(cancellationToken);
        return rows.Select(row => (row.Key, row.Name ?? string.Empty, row.Provider ?? string.Empty)).ToArray();
    }

    public async Task<(IReadOnlyList<AiUsageEvent> Items, int Total, AiUsageTotalsDto Totals)> PageAsync(
        Guid userId,
        AiUsageFilter filter,
        int page,
        int pageSize,
        CancellationToken cancellationToken)
    {
        var query = Filtered(userId, filter);
        var totals = await SumAsync(query, cancellationToken);
        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(item => item.OccurredAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(cancellationToken);
        return (items, total, totals);
    }

    private static async Task<AiUsageTotalsDto> SumAsync(IQueryable<AiUsageEvent> query, CancellationToken cancellationToken)
    {
        var sums = await query
            .GroupBy(_ => 1)
            .Select(group => new
            {
                Cost = group.Sum(item => item.CostUsd),
                Calls = group.Sum(item => item.Calls),
                Input = group.Sum(item => (long)item.InputTokens),
                Output = group.Sum(item => (long)item.OutputTokens),
            })
            .FirstOrDefaultAsync(cancellationToken);
        return sums is null
            ? new AiUsageTotalsDto(0, 0, 0, 0)
            : new AiUsageTotalsDto(sums.Cost, sums.Calls, sums.Input, sums.Output);
    }

    private IQueryable<AiUsageEvent> Filtered(Guid userId, AiUsageFilter filter)
    {
        var query = _db.AiUsageEvents.AsNoTracking().Where(item => item.UserId == userId);
        if (filter.From is { } from)
        {
            query = query.Where(item => item.OccurredAt >= from);
        }

        if (filter.To is { } to)
        {
            query = query.Where(item => item.OccurredAt < to);
        }

        if (filter.NoKey)
        {
            query = query.Where(item => item.ApiKeyId == null);
        }
        else if (filter.ApiKeyId is { } keyId)
        {
            query = query.Where(item => item.ApiKeyId == keyId);
        }

        if (!string.IsNullOrWhiteSpace(filter.Feature))
        {
            query = query.Where(item => item.Feature == filter.Feature);
        }

        if (!string.IsNullOrWhiteSpace(filter.Purpose))
        {
            query = query.Where(item => item.Purpose == filter.Purpose);
        }

        if (!string.IsNullOrWhiteSpace(filter.Model))
        {
            query = query.Where(item => item.Model == filter.Model);
        }

        if (filter.ProfileId is { } profileId)
        {
            query = query.Where(item => item.ProfileId == profileId);
        }

        if (!string.IsNullOrWhiteSpace(filter.Query))
        {
            var pattern = $"%{filter.Query.Trim().Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_")}%";
            query = query.Where(item =>
                EF.Functions.ILike(item.Subject, pattern)
                || EF.Functions.ILike(item.Purpose, pattern)
                || EF.Functions.ILike(item.Model, pattern)
                || EF.Functions.ILike(item.ProfileName, pattern)
                || EF.Functions.ILike(item.ApiKeyName, pattern));
        }

        return query;
    }
}
