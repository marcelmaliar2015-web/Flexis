using Flexis.Domain.Google;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Google;

internal sealed class GoogleFallbackGrantConfiguration : IEntityTypeConfiguration<GoogleFallbackGrant>
{
    public void Configure(EntityTypeBuilder<GoogleFallbackGrant> builder)
    {
        builder.ToTable("google_fallback_grants");
        builder.HasKey(grant => grant.Id);
        builder.Property(grant => grant.RefreshTokenProtected).IsRequired();
        builder.Property(grant => grant.AccessTokenProtected).IsRequired();
        builder.HasIndex(grant => new { grant.GoogleConnectionId, grant.GoogleClientCredentialId }).IsUnique();
        builder.HasOne<GoogleConnection>()
            .WithMany()
            .HasForeignKey(grant => grant.GoogleConnectionId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<GoogleClientCredentials>()
            .WithMany()
            .HasForeignKey(grant => grant.GoogleClientCredentialId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
