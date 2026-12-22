using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

internal sealed class JobFinancialInvoiceConfiguration : IEntityTypeConfiguration<JobFinancialInvoice>
{
    public void Configure(EntityTypeBuilder<JobFinancialInvoice> builder)
    {
        builder.ToTable("job_financial_invoices");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Amount).HasPrecision(14, 2);
        builder.Property(item => item.LinesJson).IsRequired();
        builder.Property(item => item.Note).HasMaxLength(500).IsRequired();
        builder.Ignore(item => item.IsVoided);
        builder.HasIndex(item => new { item.UserId, item.Number }).IsUnique();
    }
}

internal sealed class JobFinancialInvoiceRepository : IJobFinancialInvoiceRepository
{
    private readonly FlexisDbContext _db;

    public JobFinancialInvoiceRepository(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task<IReadOnlyList<JobFinancialInvoice>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        return await _db.JobFinancialInvoices
            .Where(item => item.UserId == userId)
            .OrderBy(item => item.Number)
            .ToListAsync(cancellationToken);
    }

    public Task<JobFinancialInvoice?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return _db.JobFinancialInvoices.FirstOrDefaultAsync(item => item.UserId == userId && item.Id == id, cancellationToken);
    }

    public async Task AddAsync(JobFinancialInvoice invoice, CancellationToken cancellationToken)
    {
        await _db.JobFinancialInvoices.AddAsync(invoice, cancellationToken);
    }

    public Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        return _db.SaveChangesAsync(cancellationToken);
    }
}
