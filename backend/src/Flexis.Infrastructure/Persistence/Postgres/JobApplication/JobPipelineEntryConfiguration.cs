using Flexis.Domain.JobApplication;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobPipelineEntryConfiguration : IEntityTypeConfiguration<JobPipelineEntry>
{
    public void Configure(EntityTypeBuilder<JobPipelineEntry> builder)
    {
        builder.ToTable("job_pipeline_entries");
        builder.HasKey(entry => entry.Id);
        builder.Property(entry => entry.LocationName).HasMaxLength(100).IsRequired();
        builder.Property(entry => entry.ApplyRate).HasPrecision(12, 4);
        builder.Property(entry => entry.BonusRate).HasPrecision(12, 4);
        builder.HasIndex(entry => new { entry.UserId, entry.ProfileId, entry.SourceId, entry.LocationSheetId })
            .IsUnique();
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(entry => entry.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
