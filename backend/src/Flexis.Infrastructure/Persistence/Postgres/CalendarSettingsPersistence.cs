using Flexis.Application.Calendar;
using Flexis.Domain.Calendar;
using Flexis.Domain.Users;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres;

internal sealed class UserCalendarSettingsConfiguration : IEntityTypeConfiguration<UserCalendarSettings>
{
    public void Configure(EntityTypeBuilder<UserCalendarSettings> builder)
    {
        builder.ToTable("user_calendar_settings");
        builder.HasKey(item => item.UserId);
        builder.Property(item => item.SettingsJson).IsRequired().HasMaxLength(4000);
        builder.HasOne<User>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class CalendarSettingsRepository : ICalendarSettingsRepository
{
    private readonly FlexisDbContext _db;

    public CalendarSettingsRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public Task<UserCalendarSettings?> GetAsync(Guid userId, CancellationToken cancellationToken) =>
        _db.UserCalendarSettings.FirstOrDefaultAsync(item => item.UserId == userId, cancellationToken);

    public async Task AddAsync(UserCalendarSettings settings, CancellationToken cancellationToken) =>
        await _db.UserCalendarSettings.AddAsync(settings, cancellationToken);

    public Task SaveChangesAsync(CancellationToken cancellationToken) => _db.SaveChangesAsync(cancellationToken);
}
