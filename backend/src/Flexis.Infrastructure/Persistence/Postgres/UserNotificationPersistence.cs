using Flexis.Application.Notifications;
using Flexis.Domain.Notifications;
using Flexis.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres;

internal sealed class UserNotificationStateConfiguration : IEntityTypeConfiguration<UserNotificationState>
{
    public void Configure(EntityTypeBuilder<UserNotificationState> builder)
    {
        builder.ToTable("user_notification_states");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Key).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Fingerprint).IsRequired().HasMaxLength(200);
        builder.HasIndex(item => new { item.UserId, item.Key }).IsUnique();
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class UserNotificationPreferencesConfiguration : IEntityTypeConfiguration<UserNotificationPreferences>
{
    public void Configure(EntityTypeBuilder<UserNotificationPreferences> builder)
    {
        builder.ToTable("user_notification_preferences");
        builder.HasKey(item => item.UserId);
        builder.Property(item => item.MutedCategories).IsRequired().HasMaxLength(1000);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class UserNotificationRepository : IUserNotificationRepository
{
    private readonly FlexisDbContext _db;

    public UserNotificationRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<UserNotificationState>> ListStatesAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.UserNotificationStates.Where(item => item.UserId == userId).ToListAsync(cancellationToken);
    }

    public async Task AddStateAsync(UserNotificationState state, CancellationToken cancellationToken)
    {
        await _db.UserNotificationStates.AddAsync(state, cancellationToken);
    }

    public Task<UserNotificationPreferences?> GetPreferencesAsync(Guid userId, CancellationToken cancellationToken)
    {
        return _db.UserNotificationPreferences.FirstOrDefaultAsync(item => item.UserId == userId, cancellationToken);
    }

    public async Task AddPreferencesAsync(UserNotificationPreferences preferences, CancellationToken cancellationToken)
    {
        await _db.UserNotificationPreferences.AddAsync(preferences, cancellationToken);
    }

    public async Task PruneAsync(Guid userId, IReadOnlyCollection<string> liveKeys, DateTimeOffset before, CancellationToken cancellationToken)
    {
        var keys = liveKeys.ToArray();
        await _db.UserNotificationStates
            .Where(item => item.UserId == userId && item.UpdatedAt < before && !keys.Contains(item.Key))
            .ExecuteDeleteAsync(cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
