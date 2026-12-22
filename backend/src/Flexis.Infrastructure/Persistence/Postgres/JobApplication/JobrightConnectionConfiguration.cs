using Flexis.Domain.JobApplication;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobrightConnectionConfiguration : IEntityTypeConfiguration<JobrightConnection>
{
    public void Configure(EntityTypeBuilder<JobrightConnection> builder)
    {
        builder.ToTable("jobright_connections");
        builder.HasKey(item => item.Id);
        builder.HasIndex(item => item.UserId).IsUnique();
        builder.Property(item => item.SessionProtected).IsRequired();
        builder.Property(item => item.SessionState).HasConversion<int>().IsRequired();
        builder.Property(item => item.FilterName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.LocationName).IsRequired().HasMaxLength(200);
        builder.Property(item => item.LastRunStatus).IsRequired().HasMaxLength(40);
        builder.Property(item => item.LastRunMessage).IsRequired().HasMaxLength(2000);
        builder.Property(item => item.FiltersJson).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.ScanAnchorJobId).IsRequired().HasMaxLength(100).HasDefaultValue(string.Empty);
        builder.Property(item => item.FilterFingerprint).IsRequired().HasMaxLength(64).HasDefaultValue(string.Empty);
        builder.Property(item => item.CarryOverJobs).HasDefaultValue(0);
        builder.Ignore(item => item.HasSession);
        builder.Ignore(item => item.HasTarget);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobrightSeenJobConfiguration : IEntityTypeConfiguration<JobrightSeenJob>
{
    public void Configure(EntityTypeBuilder<JobrightSeenJob> builder)
    {
        builder.ToTable("jobright_seen_jobs");
        builder.HasKey(item => new { item.UserId, item.JobId });
        builder.Property(item => item.JobId).IsRequired().HasMaxLength(100);
        builder.HasIndex(item => new { item.UserId, item.SeenAt });
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobrightFetchRunConfiguration : IEntityTypeConfiguration<JobrightFetchRun>
{
    public void Configure(EntityTypeBuilder<JobrightFetchRun> builder)
    {
        builder.ToTable("jobright_fetch_runs");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Trigger).IsRequired().HasMaxLength(20);
        builder.Property(item => item.Status).IsRequired().HasMaxLength(20);
        builder.Property(item => item.ReasonsJson).IsRequired().HasColumnType("text").HasDefaultValue("{}");
        builder.Property(item => item.Message).IsRequired().HasMaxLength(4000);
        builder.HasIndex(item => new { item.UserId, item.FinishedAt });
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
