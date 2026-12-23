using Flexis.Domain.Groups;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobFetchPresetConfiguration : IEntityTypeConfiguration<JobFetchPreset>
{
    public void Configure(EntityTypeBuilder<JobFetchPreset> builder)
    {
        builder.ToTable("job_fetch_presets");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Name).IsRequired().HasMaxLength(JobFetchPreset.MaxNameLength);
        builder.Property(item => item.Description).IsRequired().HasMaxLength(JobFetchPreset.MaxDescriptionLength);
        builder.Property(item => item.FiltersJson).IsRequired().HasColumnType("text");
        builder.HasIndex(item => new { item.UserId, item.Name }).IsUnique();
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchFeedConfiguration : IEntityTypeConfiguration<JobFetchFeed>
{
    public void Configure(EntityTypeBuilder<JobFetchFeed> builder)
    {
        builder.ToTable("job_fetch_feeds");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Name).IsRequired().HasMaxLength(JobFetchFeed.MaxNameLength);
        builder.Property(item => item.LocationName).IsRequired().HasMaxLength(200);
        builder.Property(item => item.EnginesJson).IsRequired().HasColumnType("text");
        builder.Property(item => item.LastRunStatus).IsRequired().HasMaxLength(40);
        builder.Property(item => item.LastRunMessage).IsRequired().HasMaxLength(2000);
        builder.Property(item => item.LearnCompanies).HasDefaultValue(false);
        builder.Property(item => item.CompanyLookups).HasDefaultValue(0);
        builder.Ignore(item => item.HasTarget);
        builder.HasIndex(item => item.UserId);
        builder.HasOne<JobFetchPreset>().WithMany().HasForeignKey(item => item.PresetId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchBoardConfiguration : IEntityTypeConfiguration<JobFetchBoard>
{
    public void Configure(EntityTypeBuilder<JobFetchBoard> builder)
    {
        builder.ToTable("job_fetch_boards");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Provider).IsRequired().HasMaxLength(20);
        builder.Property(item => item.Token).IsRequired().HasMaxLength(200);
        builder.Property(item => item.CompanyName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Origin).IsRequired().HasMaxLength(20);
        builder.Property(item => item.LastStatus).IsRequired().HasMaxLength(20);
        builder.Property(item => item.RemoteRegions).IsRequired().HasMaxLength(JobFetchBoard.MaxRegionsLength).HasDefaultValue(string.Empty);
        builder.HasIndex(item => new { item.UserId, item.Provider, item.Token }).IsUnique();
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchBoardProbeConfiguration : IEntityTypeConfiguration<JobFetchBoardProbe>
{
    public void Configure(EntityTypeBuilder<JobFetchBoardProbe> builder)
    {
        builder.ToTable("job_fetch_board_probes");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Key).IsRequired().HasMaxLength(JobFetchBoardProbe.MaxKeyLength);
        builder.Property(item => item.Source).IsRequired().HasMaxLength(20).HasDefaultValue(string.Empty);
        builder.Property(item => item.Company).IsRequired().HasMaxLength(300).HasDefaultValue(string.Empty);
        builder.Property(item => item.BoardProvider).IsRequired().HasMaxLength(20).HasDefaultValue(string.Empty);
        builder.Property(item => item.BoardToken).IsRequired().HasMaxLength(200).HasDefaultValue(string.Empty);
        builder.Property(item => item.Candidates).IsRequired().HasMaxLength(600).HasDefaultValue(string.Empty);
        builder.Property(item => item.Titles).IsRequired().HasMaxLength(2000).HasDefaultValue(string.Empty);
        builder.Ignore(item => item.Pending);
        builder.HasIndex(item => new { item.UserId, item.Key }).IsUnique();
        builder.HasIndex(item => new { item.CheckedAt, item.QueuedAt });
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchHistoryEntryConfiguration : IEntityTypeConfiguration<JobFetchHistoryEntry>
{
    public void Configure(EntityTypeBuilder<JobFetchHistoryEntry> builder)
    {
        builder.ToTable("job_fetch_history");
        builder.HasKey(item => new { item.FeedId, item.Key });
        builder.Property(item => item.Key).IsRequired().HasMaxLength(JobFetchHistoryEntry.MaxKeyLength);
        builder.HasIndex(item => new { item.FeedId, item.SeenAt });
        builder.HasIndex(item => item.UserId);
        builder.HasOne<JobFetchFeed>().WithMany().HasForeignKey(item => item.FeedId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchRunConfiguration : IEntityTypeConfiguration<JobFetchRun>
{
    public void Configure(EntityTypeBuilder<JobFetchRun> builder)
    {
        builder.ToTable("job_fetch_runs");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.FeedName).IsRequired().HasMaxLength(JobFetchFeed.MaxNameLength).HasDefaultValue(string.Empty);
        builder.Property(item => item.Trigger).IsRequired().HasMaxLength(20);
        builder.Property(item => item.Status).IsRequired().HasMaxLength(20);
        builder.Property(item => item.ReasonsJson).IsRequired().HasColumnType("text").HasDefaultValue("{}");
        builder.Property(item => item.EnginesJson).IsRequired().HasColumnType("text").HasDefaultValue("[]");
        builder.Property(item => item.SamplesJson).IsRequired().HasColumnType("text").HasDefaultValue("[]");
        builder.Property(item => item.Message).IsRequired().HasMaxLength(4000);
        builder.Ignore(item => item.IsPreview);
        builder.HasIndex(item => new { item.UserId, item.FinishedAt });
        builder.HasIndex(item => new { item.FeedId, item.FinishedAt });
        builder.HasOne<JobFetchFeed>().WithMany().HasForeignKey(item => item.FeedId).OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<Group>().WithMany().HasForeignKey(item => item.UserId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchBoardFeedStatConfiguration : IEntityTypeConfiguration<JobFetchBoardFeedStat>
{
    public void Configure(EntityTypeBuilder<JobFetchBoardFeedStat> builder)
    {
        builder.ToTable("job_fetch_board_feed_stats");
        builder.HasKey(item => item.Id);
        builder.HasIndex(item => new { item.FeedId, item.BoardId }).IsUnique();
        builder.HasIndex(item => item.UserId);
        builder.HasOne<JobFetchBoard>().WithMany().HasForeignKey(item => item.BoardId).OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<JobFetchFeed>().WithMany().HasForeignKey(item => item.FeedId).OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobFetchAddedJobConfiguration : IEntityTypeConfiguration<JobFetchAddedJob>
{
    public void Configure(EntityTypeBuilder<JobFetchAddedJob> builder)
    {
        builder.ToTable("job_fetch_added_jobs");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Engine).IsRequired().HasMaxLength(20);
        builder.Property(item => item.Company).IsRequired().HasMaxLength(JobFetchAddedJob.MaxCompanyLength);
        builder.Property(item => item.CompanyKey).IsRequired().HasMaxLength(JobFetchAddedJob.MaxCompanyLength);
        builder.Property(item => item.BoardProvider).IsRequired().HasMaxLength(20);
        builder.Property(item => item.BoardToken).IsRequired().HasMaxLength(200);
        builder.HasIndex(item => new { item.UserId, item.AddedAt });
        builder.HasIndex(item => item.FeedId);
        builder.HasOne<JobFetchFeed>().WithMany().HasForeignKey(item => item.FeedId).OnDelete(DeleteBehavior.Cascade);
    }
}
