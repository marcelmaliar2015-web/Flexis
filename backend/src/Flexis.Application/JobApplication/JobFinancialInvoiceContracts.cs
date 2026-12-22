using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

/// <summary>One profile on an invoice: new Applied and Interview rows since the last invoice, at the profile's rates.</summary>
public sealed record JobInvoiceLineDto(
    Guid ProfileId,
    string ProfileTitle,
    int Applied,
    decimal ApplyRate,
    decimal AppliedAmount,
    int Interviews,
    decimal BonusRate,
    decimal InterviewAmount,
    decimal Amount,
    int LifetimeApplied,
    int LifetimeInterviews);

/// <summary>The open (unpaid) invoice: what is owed now.</summary>
public sealed record JobInvoiceDraftDto(
    int Number,
    DateTimeOffset? PeriodStart,
    DateTimeOffset AsOf,
    IReadOnlyList<JobInvoiceLineDto> Lines,
    int Applied,
    int Interviews,
    decimal Total,
    DateTimeOffset? LastPaidAt,
    decimal LastPaidAmount,
    decimal PaidTotal,
    int PaidCount);

public sealed record JobInvoiceDto(
    Guid Id,
    int Number,
    DateTimeOffset? PeriodStart,
    DateTimeOffset PaidAt,
    decimal Amount,
    int Applied,
    int Interviews,
    IReadOnlyList<JobInvoiceLineDto> Lines,
    string Note,
    DateTimeOffset? VoidedAt,
    bool CanUndo);

/// <summary>ExpectedTotal is the amount the user saw; the payment is refused if the bill changed since.</summary>
public sealed record JobInvoicePayRequest(decimal ExpectedTotal, string? Note);

public interface IJobFinancialInvoiceRepository
{
    Task<IReadOnlyList<JobFinancialInvoice>> ListAsync(Guid userId, CancellationToken cancellationToken);

    Task<JobFinancialInvoice?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken);

    Task AddAsync(JobFinancialInvoice invoice, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
