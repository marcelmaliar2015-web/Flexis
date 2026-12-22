using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Turns the Financial board into an invoice. What is owed = Applied and Interview rows (lifetime: main + archived)
/// not covered by an earlier paid invoice, priced at each profile's current rates. Paying records the invoice, so
/// the next one starts from 0. Undo (latest invoice only) puts its rows back on the open invoice.
/// </summary>
public sealed class JobFinancialInvoiceService
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static readonly ConcurrentDictionary<Guid, SemaphoreSlim> PayLocks = new();

    private readonly JobFinancialService _financial;
    private readonly IJobFinancialInvoiceRepository _invoices;
    private readonly JobApplicationActivity _activity;

    public JobFinancialInvoiceService(
        JobFinancialService financial,
        IJobFinancialInvoiceRepository invoices,
        JobApplicationActivity activity)
    {
        _financial = financial;
        _invoices = invoices;
        _activity = activity;
    }

    public async Task<JobInvoiceDraftDto> GetDraftAsync(Guid userId, CancellationToken cancellationToken)
    {
        var board = await _financial.GetPricingBoardAsync(userId, cancellationToken);
        var invoices = await _invoices.ListAsync(userId, cancellationToken);
        return BuildDraft(board, invoices);
    }

    public async Task<IReadOnlyList<JobInvoiceDto>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var invoices = await _invoices.ListAsync(userId, cancellationToken);
        var latest = invoices.Where(item => !item.IsVoided).MaxBy(item => item.Number);
        return invoices
            .OrderByDescending(item => item.Number)
            .Select(item => ToDto(item, latest?.Id == item.Id))
            .ToArray();
    }

    public async Task<JobInvoiceDto> PayAsync(Guid userId, JobInvoicePayRequest request, CancellationToken cancellationToken)
    {
        var gate = PayLocks.GetOrAdd(userId, _ => new SemaphoreSlim(1, 1));
        await gate.WaitAsync(cancellationToken);
        try
        {
            var board = await _financial.GetPricingBoardAsync(userId, cancellationToken);
            var invoices = await _invoices.ListAsync(userId, cancellationToken);
            var draft = BuildDraft(board, invoices);
            if (draft.Lines.All(line => line.Applied == 0 && line.Interviews == 0))
            {
                throw new ValidationFailedException("Nothing to pay: no new Applied or Interview rows since the last invoice.");
            }

            if (Math.Round(request.ExpectedTotal, 2) != draft.Total)
            {
                throw new ConflictException(
                    $"The amount due changed to {Money(draft.Total)} since you opened the invoice. Review it and pay again.");
            }

            var note = (request.Note ?? string.Empty).Trim();
            if (note.Length > 500)
            {
                throw new ValidationFailedException("Keep the note under 500 characters.");
            }

            var invoice = JobFinancialInvoice.Create(
                userId,
                draft.Number,
                draft.PeriodStart,
                DateTimeOffset.UtcNow,
                draft.Total,
                draft.Applied,
                draft.Interviews,
                JsonSerializer.Serialize(draft.Lines.Where(line => line.Applied != 0 || line.Interviews != 0).ToArray(), Json),
                note);
            await _invoices.AddAsync(invoice, cancellationToken);
            await _invoices.SaveChangesAsync(cancellationToken);
            await _activity.WriteAsync(
                userId,
                "financial",
                "invoice-paid",
                $"Paid invoice #{invoice.Number}: {Money(invoice.Amount)}",
                $"{invoice.Applied} applied and {invoice.Interviews} interview(s) since {(invoice.PeriodStart is { } start ? start.ToString("u", CultureInfo.InvariantCulture) : "the start")}. The next invoice starts from 0.",
                cancellationToken);
            return ToDto(invoice, canUndo: true);
        }
        finally
        {
            gate.Release();
        }
    }

    public async Task<JobInvoiceDto> UndoAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var invoice = await _invoices.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Invoice was not found.");
        var invoices = await _invoices.ListAsync(userId, cancellationToken);
        var latest = invoices.Where(item => !item.IsVoided).MaxBy(item => item.Number);
        if (invoice.IsVoided)
        {
            throw new ConflictException($"Invoice #{invoice.Number} is already undone.");
        }

        if (latest?.Id != invoice.Id)
        {
            throw new ConflictException("Only the latest paid invoice can be undone.");
        }

        invoice.Void(DateTimeOffset.UtcNow);
        await _invoices.SaveChangesAsync(cancellationToken);
        await _activity.WriteAsync(
            userId,
            "financial",
            "invoice-undo",
            $"Undid invoice #{invoice.Number} ({Money(invoice.Amount)})",
            "Its rows are back on the open invoice.",
            cancellationToken);
        return ToDto(invoice, canUndo: false);
    }

    private static JobInvoiceDraftDto BuildDraft(JobFinancialBoardDto board, IReadOnlyList<JobFinancialInvoice> invoices)
    {
        var paid = invoices.Where(item => !item.IsVoided).ToArray();
        var billed = new Dictionary<Guid, (int Applied, int Interviews)>();
        foreach (var line in paid.SelectMany(Lines))
        {
            var current = billed.GetValueOrDefault(line.ProfileId);
            billed[line.ProfileId] = (current.Applied + line.Applied, current.Interviews + line.Interviews);
        }

        // One line per profile (two pipeline entries on the same profile share its rows; the first entry's rates win).
        var lines = board.Rows
            .GroupBy(row => row.ProfileId)
            .Select(group => group.First())
            .Select(row =>
            {
                var before = billed.GetValueOrDefault(row.ProfileId);
                var applied = row.LifetimeApplied - before.Applied;
                var interviews = row.LifetimeInterviews - before.Interviews;
                var appliedAmount = Math.Round(applied * row.ApplyRate, 2, MidpointRounding.AwayFromZero);
                var interviewAmount = Math.Round(interviews * row.BonusRate, 2, MidpointRounding.AwayFromZero);
                return new JobInvoiceLineDto(
                    row.ProfileId,
                    row.ProfileTitle,
                    applied,
                    row.ApplyRate,
                    appliedAmount,
                    interviews,
                    row.BonusRate,
                    interviewAmount,
                    appliedAmount + interviewAmount,
                    row.LifetimeApplied,
                    row.LifetimeInterviews);
            })
            .OrderBy(line => line.ProfileTitle, StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var last = paid.MaxBy(item => item.PaidAt);
        return new JobInvoiceDraftDto(
            invoices.Count == 0 ? 1 : invoices.Max(item => item.Number) + 1,
            last?.PaidAt,
            DateTimeOffset.UtcNow,
            lines,
            lines.Sum(line => line.Applied),
            lines.Sum(line => line.Interviews),
            lines.Sum(line => line.Amount),
            last?.PaidAt,
            last?.Amount ?? 0,
            paid.Sum(item => item.Amount),
            paid.Length);
    }

    private static IReadOnlyList<JobInvoiceLineDto> Lines(JobFinancialInvoice invoice)
    {
        try
        {
            return JsonSerializer.Deserialize<JobInvoiceLineDto[]>(invoice.LinesJson, Json) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static JobInvoiceDto ToDto(JobFinancialInvoice invoice, bool canUndo)
    {
        return new JobInvoiceDto(
            invoice.Id,
            invoice.Number,
            invoice.PeriodStart,
            invoice.PaidAt,
            invoice.Amount,
            invoice.Applied,
            invoice.Interviews,
            Lines(invoice),
            invoice.Note,
            invoice.VoidedAt,
            canUndo && !invoice.IsVoided);
    }

    private static string Money(decimal amount)
    {
        return amount.ToString("$#,##0.00;-$#,##0.00", CultureInfo.InvariantCulture);
    }
}
