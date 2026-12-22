using Flexis.Application.Desktop;
using Flexis.Domain.Desktop;
using Flexis.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres;

internal sealed class DesktopDeviceConfiguration : IEntityTypeConfiguration<DesktopDevice>
{
    public void Configure(EntityTypeBuilder<DesktopDevice> builder)
    {
        builder.ToTable("desktop_devices");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Name).IsRequired().HasMaxLength(100);
        builder.Property(item => item.Platform).IsRequired().HasMaxLength(40);
        builder.Property(item => item.AppVersion).IsRequired().HasMaxLength(40);
        builder.Property(item => item.TokenHash).IsRequired().HasMaxLength(64);
        builder.Property(item => item.LastIp).IsRequired().HasMaxLength(64);
        builder.Ignore(item => item.IsActive);
        builder.HasIndex(item => item.TokenHash).IsUnique();
        builder.HasIndex(item => item.UserId);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class DesktopPairingConfiguration : IEntityTypeConfiguration<DesktopPairing>
{
    public void Configure(EntityTypeBuilder<DesktopPairing> builder)
    {
        builder.ToTable("desktop_pairings");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.DeviceCodeHash).IsRequired().HasMaxLength(64);
        builder.Property(item => item.UserCode).IsRequired().HasMaxLength(9);
        builder.Property(item => item.DeviceName).IsRequired().HasMaxLength(100);
        builder.Property(item => item.Platform).IsRequired().HasMaxLength(40);
        builder.Property(item => item.AppVersion).IsRequired().HasMaxLength(40);
        builder.Property(item => item.RequestIp).IsRequired().HasMaxLength(64);
        builder.Property(item => item.Status).HasConversion<int>();
        builder.HasIndex(item => item.DeviceCodeHash).IsUnique();
        builder.HasIndex(item => item.UserCode);
    }
}

internal sealed class DesktopMailEventConfiguration : IEntityTypeConfiguration<DesktopMailEvent>
{
    public void Configure(EntityTypeBuilder<DesktopMailEvent> builder)
    {
        builder.ToTable("desktop_mail_events");
        builder.HasKey(item => item.Sequence);
        builder.Property(item => item.Sequence).UseIdentityAlwaysColumn();
        builder.Property(item => item.MailboxEmail).IsRequired().HasMaxLength(320);
        builder.Property(item => item.MessageId).IsRequired().HasMaxLength(512);
        builder.Property(item => item.Label).IsRequired().HasMaxLength(40);
        builder.Property(item => item.Subject).IsRequired().HasMaxLength(500);
        builder.Property(item => item.FromAddress).IsRequired().HasMaxLength(320);
        builder.HasIndex(item => new { item.UserId, item.Sequence });
        builder.HasIndex(item => item.CreatedAt);
        // UserId holds the owning group's id (ADR 061): every member with Mail Check access gets the event.
        builder.HasOne<Flexis.Domain.Groups.Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class DesktopRepository : IDesktopRepository
{
    private readonly FlexisDbContext _db;

    public DesktopRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task AddPairingAsync(DesktopPairing pairing, CancellationToken cancellationToken) =>
        await _db.DesktopPairings.AddAsync(pairing, cancellationToken);

    public Task<DesktopPairing?> GetPairingByDeviceCodeHashAsync(string deviceCodeHash, CancellationToken cancellationToken) =>
        _db.DesktopPairings.FirstOrDefaultAsync(item => item.DeviceCodeHash == deviceCodeHash, cancellationToken);

    public Task<DesktopPairing?> GetPairingByUserCodeAsync(string userCode, CancellationToken cancellationToken) =>
        _db.DesktopPairings
            .Where(item => item.UserCode == userCode)
            .OrderByDescending(item => item.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);

    public Task<bool> UserCodeInUseAsync(string userCode, DateTimeOffset now, CancellationToken cancellationToken) =>
        _db.DesktopPairings.AnyAsync(item => item.UserCode == userCode && item.ExpiresAt > now, cancellationToken);

    public async Task PrunePairingsAsync(DateTimeOffset before, CancellationToken cancellationToken) =>
        await _db.DesktopPairings.Where(item => item.ExpiresAt < before).ExecuteDeleteAsync(cancellationToken);

    public async Task AddDeviceAsync(DesktopDevice device, CancellationToken cancellationToken) =>
        await _db.DesktopDevices.AddAsync(device, cancellationToken);

    public Task<DesktopDevice?> GetDeviceByTokenHashAsync(string tokenHash, CancellationToken cancellationToken) =>
        _db.DesktopDevices.FirstOrDefaultAsync(item => item.TokenHash == tokenHash, cancellationToken);

    public Task<DesktopDevice?> GetDeviceAsync(Guid userId, Guid deviceId, CancellationToken cancellationToken) =>
        _db.DesktopDevices.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == deviceId, cancellationToken);

    public Task<bool> IsDeviceActiveAsync(Guid deviceId, CancellationToken cancellationToken) =>
        _db.DesktopDevices.AsNoTracking().AnyAsync(item => item.Id == deviceId && item.RevokedAt == null, cancellationToken);

    public async Task<IReadOnlyList<DesktopDevice>> ListDevicesAsync(Guid userId, CancellationToken cancellationToken) =>
        await _db.DesktopDevices.AsNoTracking().Where(item => item.UserId == userId).ToListAsync(cancellationToken);

    public async Task AddMailEventAsync(DesktopMailEvent mailEvent, CancellationToken cancellationToken) =>
        await _db.DesktopMailEvents.AddAsync(mailEvent, cancellationToken);

    public async Task<IReadOnlyList<DesktopMailEvent>> ListMailEventsAfterAsync(
        IReadOnlyCollection<Guid> groupIds,
        long afterSequence,
        int take,
        CancellationToken cancellationToken) =>
        await _db.DesktopMailEvents
            .AsNoTracking()
            .Where(item => groupIds.Contains(item.UserId) && item.Sequence > afterSequence)
            .OrderBy(item => item.Sequence)
            .Take(take)
            .ToListAsync(cancellationToken);

    public async Task<IReadOnlyList<DesktopMailEvent>> ListRecentMailEventsAsync(
        IReadOnlyCollection<Guid> groupIds,
        int take,
        CancellationToken cancellationToken) =>
        await _db.DesktopMailEvents
            .AsNoTracking()
            .Where(item => groupIds.Contains(item.UserId))
            .OrderByDescending(item => item.Sequence)
            .Take(take)
            .ToListAsync(cancellationToken);

    public async Task<long> GetLatestSequenceAsync(IReadOnlyCollection<Guid> groupIds, CancellationToken cancellationToken) =>
        await _db.DesktopMailEvents
            .Where(item => groupIds.Contains(item.UserId))
            .MaxAsync(item => (long?)item.Sequence, cancellationToken) ?? 0;

    public async Task PruneMailEventsAsync(DateTimeOffset before, CancellationToken cancellationToken) =>
        await _db.DesktopMailEvents.Where(item => item.CreatedAt < before).ExecuteDeleteAsync(cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}
