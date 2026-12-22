using Flexis.Domain.MailCheck;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.MailCheck;

internal sealed class MailCheckProcessedMessageConfiguration : IEntityTypeConfiguration<MailCheckProcessedMessage>
{
    public void Configure(EntityTypeBuilder<MailCheckProcessedMessage> builder)
    {
        builder.ToTable("mail_check_processed_messages");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.MessageId).HasMaxLength(512).IsRequired();
        builder.Property(item => item.Label).HasMaxLength(32).IsRequired();
        builder.HasIndex(item => new { item.MailConnectionId, item.MessageId }).IsUnique();
        builder.Property(item => item.ThreadId).HasMaxLength(256).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.Subject).HasMaxLength(500).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.FromAddress).HasMaxLength(500).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.Snippet).HasMaxLength(500).IsRequired().HasDefaultValue(string.Empty);
        builder.HasIndex(item => new { item.UserId, item.ReceivedAt });
        builder.Property(item => item.JobCompany).HasMaxLength(200).IsRequired().HasDefaultValue(string.Empty);
        builder.Property(item => item.JobTitle).HasMaxLength(300).IsRequired().HasDefaultValue(string.Empty);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<MailConnection>()
            .WithMany()
            .HasForeignKey(item => item.MailConnectionId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
