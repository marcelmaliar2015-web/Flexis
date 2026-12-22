using Flexis.Domain.Ai;
using Flexis.Domain.MailCheck;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.MailCheck;

internal sealed class MailCheckSettingsConfiguration : IEntityTypeConfiguration<MailCheckSettings>
{
    public void Configure(EntityTypeBuilder<MailCheckSettings> builder)
    {
        builder.ToTable("mail_check_settings");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Model).HasMaxLength(128).IsRequired();
        builder.Property(item => item.Provider).HasConversion<int>().IsRequired();
        builder.Property(item => item.AnthropicModel).HasMaxLength(128).IsRequired();
        builder.Ignore(item => item.HasApiKey);
        builder.Ignore(item => item.ActiveModel);
        builder.Property(item => item.ClassifierPrompt).HasColumnType("text").IsRequired();
        builder.Property(item => item.LabelActionsJson).HasColumnType("text").IsRequired();
        builder.Property(item => item.NeedActionLabelsJson).HasColumnType("text").IsRequired();
        builder.Property(item => item.PinDeleteAfterJson).HasColumnType("text").IsRequired().HasDefaultValue("{}");
        builder.Property(item => item.AutoCheckEnabled).IsRequired();
        builder.Property(item => item.LastError).HasMaxLength(500).IsRequired();
        builder.HasIndex(item => item.UserId).IsUnique();
        builder.HasOne<AiApiKey>()
            .WithMany()
            .HasForeignKey(item => item.ApiKeyId)
            .OnDelete(DeleteBehavior.SetNull);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
