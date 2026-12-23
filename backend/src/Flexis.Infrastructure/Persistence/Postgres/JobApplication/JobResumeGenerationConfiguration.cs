using Flexis.Domain.JobApplication;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobResumeGenerationConfiguration : IEntityTypeConfiguration<JobResumeGeneration>
{
    public void Configure(EntityTypeBuilder<JobResumeGeneration> builder)
    {
        builder.ToTable("job_resume_generations");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.ListingKey).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.CompanyName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Position).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Link).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.Method).HasConversion<int>().IsRequired();
        builder.Property(item => item.Provider).HasConversion<int>().IsRequired();
        builder.Property(item => item.Model).IsRequired().HasMaxLength(128);
        builder.Property(item => item.DriveFileId).IsRequired().HasMaxLength(256);
        builder.Property(item => item.Url).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.Error).IsRequired().HasMaxLength(1000);
        builder.Property(item => item.EstimatedCostUsd).HasPrecision(18, 8);
        builder.HasIndex(item => new { item.ProfileId, item.CreatedAt });
        builder.HasIndex(item => item.RunId);
        builder.HasIndex(item => new { item.UserId, item.CreatedAt });
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<JobCatalogItem>()
            .WithMany()
            .HasForeignKey(item => item.ProfileId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
