using Flexis.Domain.JobApplication;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobInterviewConfiguration : IEntityTypeConfiguration<JobInterview>
{
    public void Configure(EntityTypeBuilder<JobInterview> builder)
    {
        builder.ToTable("job_interviews");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.ListingKey).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.CompanyName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Position).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Link).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.Title).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Notes).IsRequired().HasMaxLength(2000);
        builder.Property(item => item.Source).IsRequired().HasMaxLength(20);
        builder.Property(item => item.MessageId).IsRequired().HasMaxLength(512);
        builder.Property(item => item.RejectionKeptMessageId).IsRequired().HasMaxLength(512).HasDefaultValue(string.Empty);
        builder.Property(item => item.Status).HasConversion<int>();
        builder.HasIndex(item => new { item.UserId, item.ScheduledAt });
        builder.HasIndex(item => new { item.UserId, item.ProfileId, item.ListingKey });
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobInterviewSuggestionConfiguration : IEntityTypeConfiguration<JobInterviewSuggestion>
{
    public void Configure(EntityTypeBuilder<JobInterviewSuggestion> builder)
    {
        builder.ToTable("job_interview_suggestions");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.MessageId).IsRequired().HasMaxLength(512);
        builder.Property(item => item.Subject).IsRequired().HasMaxLength(1000);
        builder.Property(item => item.FromAddress).IsRequired().HasMaxLength(500);
        builder.Property(item => item.Company).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Position).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Title).IsRequired().HasMaxLength(300);
        builder.Property(item => item.State).HasConversion<int>();
        builder.HasIndex(item => new { item.UserId, item.MailConnectionId, item.MessageId }).IsUnique();
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
