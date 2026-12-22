using Flexis.Domain.Ai;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobProfileResumeSettingsConfiguration : IEntityTypeConfiguration<JobProfileResumeSettings>
{
    public void Configure(EntityTypeBuilder<JobProfileResumeSettings> builder)
    {
        builder.ToTable("job_profile_resume_settings");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Prompt).IsRequired();
        builder.Property(item => item.CareerPrompt).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.TwoStepResumePrompt).IsRequired().HasDefaultValue(string.Empty);
        builder.Ignore(item => item.ActiveResumePrompt);
        builder.Property(item => item.Owner).IsRequired().HasMaxLength(120);
        builder.Property(item => item.Method).HasConversion<int>().IsRequired();
        builder.Property(item => item.Model).IsRequired().HasMaxLength(128);
        builder.HasIndex(item => item.ProfileId).IsUnique();
        builder.HasOne<AiApiKey>()
            .WithMany()
            .HasForeignKey(item => item.ApiKeyId)
            .OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<JobCatalogItem>()
            .WithMany()
            .HasForeignKey(item => item.ProfileId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
