using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobResumeGenerationPromptConfiguration : IEntityTypeConfiguration<JobResumeGenerationPrompt>
{
    public void Configure(EntityTypeBuilder<JobResumeGenerationPrompt> builder)
    {
        builder.ToTable("job_resume_generation_prompts");
        builder.HasKey(item => item.GenerationId);
        builder.Property(item => item.SystemPrompt).HasColumnType("text").IsRequired();
        builder.Property(item => item.UserPrompt).HasColumnType("text").IsRequired();
        builder.Property(item => item.Response).HasColumnType("text").IsRequired();
        builder.Property(item => item.CareerPrompt).HasColumnType("text").IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.CareerResponse).HasColumnType("text").IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.CareerText).HasColumnType("text").IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.DriveFileId).IsRequired().HasMaxLength(256);
        builder.Property(item => item.DriveUrl).IsRequired().HasMaxLength(2048);
        builder.HasOne<JobResumeGeneration>()
            .WithOne()
            .HasForeignKey<JobResumeGenerationPrompt>(item => item.GenerationId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
