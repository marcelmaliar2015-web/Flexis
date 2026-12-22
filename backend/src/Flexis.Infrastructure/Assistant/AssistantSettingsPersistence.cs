using Flexis.Application.Assistant;
using Flexis.Domain.Ai;
using Flexis.Domain.Assistant;
using Flexis.Domain.Groups;
using Flexis.Infrastructure.Persistence.Postgres;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Assistant;

/// <summary>EF mapping of <see cref="AssistantGroupSettings"/> (table <c>assistant_settings</c>, one row per group).</summary>
internal sealed class AssistantGroupSettingsConfiguration : IEntityTypeConfiguration<AssistantGroupSettings>
{
    public void Configure(EntityTypeBuilder<AssistantGroupSettings> builder)
    {
        builder.ToTable("assistant_settings");
        builder.HasKey(item => item.GroupId);
        builder.Property(item => item.GroupId).ValueGeneratedNever();
        builder.Property(item => item.Model).IsRequired().HasMaxLength(AssistantGroupSettings.MaxModelLength);
        builder.Property(item => item.AnswerStyle).HasConversion<int>();
        builder.HasOne<Group>()
            .WithOne()
            .HasForeignKey<AssistantGroupSettings>(item => item.GroupId)
            .OnDelete(DeleteBehavior.Cascade);
        // Deleting the chosen key leaves the assistant without a key (it then reports "no-key").
        builder.HasOne<AiApiKey>()
            .WithMany()
            .HasForeignKey(item => item.ApiKeyId)
            .OnDelete(DeleteBehavior.SetNull);
    }
}

/// <summary>Postgres store for assistant settings (registered by AddAssistantInfrastructure).</summary>
internal sealed class PostgresAssistantSettingsStore : IAssistantSettingsStore
{
    private readonly FlexisDbContext _db;

    public PostgresAssistantSettingsStore(FlexisDbContext db)
    {
        _db = db;
    }

    public Task<AssistantGroupSettings?> GetAsync(Guid groupId, CancellationToken cancellationToken) =>
        _db.AssistantSettings.FirstOrDefaultAsync(item => item.GroupId == groupId, cancellationToken);

    public async Task SaveAsync(AssistantGroupSettings settings, CancellationToken cancellationToken)
    {
        var set = _db.AssistantSettings;
        if (_db.Entry(settings).State == EntityState.Detached)
        {
            if (await set.AnyAsync(item => item.GroupId == settings.GroupId, cancellationToken))
            {
                set.Update(settings);
            }
            else
            {
                set.Add(settings);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
    }
}
