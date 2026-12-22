using Flexis.Domain.Groups;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobListingIdentityConfiguration : IEntityTypeConfiguration<JobListingIdentity>
{
    public void Configure(EntityTypeBuilder<JobListingIdentity> builder)
    {
        builder.ToTable("job_listing_identities");
        builder.HasKey(item => item.Id);
        builder.Ignore(item => item.Code);
        builder.Property(item => item.ListingKey).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.ProfileName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.CompanyName).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Position).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Link).IsRequired().HasMaxLength(2048);
        builder.Property(item => item.ResumeUrl).IsRequired().HasMaxLength(2048);
        builder.HasIndex(item => new { item.UserId, item.Number }).IsUnique();
        builder.HasIndex(item => new { item.UserId, item.ProfileId, item.ListingKey }).IsUnique();
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
