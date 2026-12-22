using Flexis.Application.Automation;
using Flexis.Domain.Automation;
using Flexis.Domain.JobApplication;
using Flexis.Domain.Groups;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.Automation;

internal sealed class PipelineAutomationConfiguration : IEntityTypeConfiguration<PipelineAutomation>
{
    public void Configure(EntityTypeBuilder<PipelineAutomation> builder)
    {
        builder.ToTable("pipeline_automations");
        builder.HasKey(item => item.Id);
        builder.HasIndex(item => item.PipelineEntryId).IsUnique();
        builder.HasIndex(item => new { item.Enabled, item.NextRunAt });
        builder.Property(item => item.LastStatus).IsRequired().HasMaxLength(20);
        builder.Property(item => item.LastMessage).IsRequired().HasMaxLength(2000);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<JobPipelineEntry>()
            .WithMany()
            .HasForeignKey(item => item.PipelineEntryId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class PipelineAutomationRepository : IPipelineAutomationRepository
{
    private readonly FlexisDbContext _db;

    public PipelineAutomationRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<PipelineAutomation>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.PipelineAutomations.Where(item => item.UserId == userId).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<PipelineAutomation>> ListDueAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        return await _db.PipelineAutomations
            .AsNoTracking()
            .Where(item => item.Enabled && item.NextRunAt != null && item.NextRunAt <= now)
            .ToListAsync(cancellationToken);
    }

    public async Task AddAsync(PipelineAutomation automation, CancellationToken cancellationToken)
    {
        await _db.PipelineAutomations.AddAsync(automation, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
