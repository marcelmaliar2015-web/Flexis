namespace Flexis.Domain.JobApplication;

/// <summary>
/// A paid invoice: what was billed for the Applied and Interview rows added since the previous invoice.
/// Its lines (per profile, as JSON) are the baseline the next invoice counts from. Undo marks it void.
/// </summary>
public sealed class JobFinancialInvoice
{
    private JobFinancialInvoice()
    {
        LinesJson = "[]";
        Note = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    /// <summary>Invoice number, 1, 2, 3… per user (voided numbers are not reused).</summary>
    public int Number { get; private set; }

    /// <summary>When the previous invoice was paid; null for the first invoice (everything so far).</summary>
    public DateTimeOffset? PeriodStart { get; private set; }

    public DateTimeOffset PaidAt { get; private set; }

    public decimal Amount { get; private set; }

    public int Applied { get; private set; }

    public int Interviews { get; private set; }

    public string LinesJson { get; private set; }

    public string Note { get; private set; }

    public DateTimeOffset? VoidedAt { get; private set; }

    public bool IsVoided => VoidedAt is not null;

    public static JobFinancialInvoice Create(
        Guid userId,
        int number,
        DateTimeOffset? periodStart,
        DateTimeOffset paidAt,
        decimal amount,
        int applied,
        int interviews,
        string linesJson,
        string note)
    {
        return new JobFinancialInvoice
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Number = number,
            PeriodStart = periodStart,
            PaidAt = paidAt,
            Amount = amount,
            Applied = applied,
            Interviews = interviews,
            LinesJson = linesJson,
            Note = note.Trim()
        };
    }

    public void Void(DateTimeOffset at)
    {
        VoidedAt ??= at;
    }
}
