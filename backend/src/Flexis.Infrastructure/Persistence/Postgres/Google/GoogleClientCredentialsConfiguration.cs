using Flexis.Domain.Google;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Google;

internal sealed class GoogleClientCredentialsConfiguration : IEntityTypeConfiguration<GoogleClientCredentials>
{
    public void Configure(EntityTypeBuilder<GoogleClientCredentials> builder)
    {
        builder.ToTable("google_client_credentials");
        builder.HasKey(credentials => credentials.Id);
        builder.Property(credentials => credentials.ClientId).HasMaxLength(256).IsRequired();
        builder.Property(credentials => credentials.ClientSecretProtected).IsRequired();
        builder.Property(credentials => credentials.Label).HasMaxLength(100).IsRequired();
        builder.HasIndex(credentials => credentials.Priority);
        builder.HasIndex(credentials => credentials.GroupId);
        builder.HasOne<Flexis.Domain.Groups.Group>()
            .WithMany()
            .HasForeignKey(credentials => credentials.GroupId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
