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
        builder.Property(item => item.ScanAnchorJobId).IsRequired().HasMaxLength(100).HasDefaultValue(string.Empty);
        builder.Property(item => item.FilterFingerprint).IsRequired().HasMaxLength(64).HasDefaultValue(string.Empty);
        builder.Ignore(item => item.HasSession);
        builder.Ignore(item => item.IsConnected);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
