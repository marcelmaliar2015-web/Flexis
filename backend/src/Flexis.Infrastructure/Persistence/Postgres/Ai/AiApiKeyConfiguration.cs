using Flexis.Domain.Ai;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Ai;

internal sealed class AiApiKeyConfiguration : IEntityTypeConfiguration<AiApiKey>
{
    public void Configure(EntityTypeBuilder<AiApiKey> builder)
    {
        builder.ToTable("ai_api_keys");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Name).IsRequired().HasMaxLength(AiApiKey.MaxNameLength);
        builder.Property(item => item.Provider).HasConversion<int>().IsRequired();
        builder.Property(item => item.KeyProtected).IsRequired();
        builder.Property(item => item.DailyLimitUsd).HasPrecision(12, 2);
        builder.HasIndex(item => new { item.UserId, item.Name }).IsUnique();
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
