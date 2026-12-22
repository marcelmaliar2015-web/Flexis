using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class ProfileStatusUnlockConfiguration : IEntityTypeConfiguration<ProfileStatusUnlock>
{
    public void Configure(EntityTypeBuilder<ProfileStatusUnlock> builder)
    {
        builder.ToTable("profile_status_unlocks");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Scope).HasConversion<string>().HasMaxLength(24).IsRequired();
        builder.Property(item => item.RowsLabel).HasMaxLength(400).IsRequired();
        builder.Property(item => item.RowKeysJson).IsRequired();
        builder.HasIndex(item => new { item.UserId, item.ExpiresAt });
        builder.HasIndex(item => new { item.ProfileId, item.ExpiresAt });
        builder.HasOne<JobCatalogItem>()
            .WithMany()
            .HasForeignKey(item => item.ProfileId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
