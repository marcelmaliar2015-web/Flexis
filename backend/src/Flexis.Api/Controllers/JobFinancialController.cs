using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication)]
[Route("api/job-application/financial")]
public sealed class JobFinancialController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobFinancialBoardDto> Get(
        [FromServices] JobFinancialService financial,
        CancellationToken cancellationToken,
        [FromQuery] string? timeZone = null)
    {
        return financial.GetBoardAsync(CurrentGroupId(), cancellationToken, timeZone);
    }

    [HttpPut("defaults")]
    public Task<JobFinancialDefaultsDto> UpdateDefaults(
        [FromBody] JobFinancialRatesRequest request,
        [FromServices] JobFinancialService financial,
        CancellationToken cancellationToken)
    {
        return financial.UpdateDefaultsAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpPut("rows/{entryId:guid}/rates")]
    public Task<JobFinancialRowDto> UpdateRates(
        Guid entryId,
        [FromBody] JobFinancialRatesRequest request,
        [FromServices] JobFinancialService financial,
        CancellationToken cancellationToken)
    {
        return financial.UpdateRatesAsync(CurrentGroupId(), entryId, request, cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Tab = "financial")]
    [HttpGet("invoice")]
    public Task<JobInvoiceDraftDto> GetInvoice(
        [FromServices] JobFinancialInvoiceService invoices,
        CancellationToken cancellationToken)
    {
        return invoices.GetDraftAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Tab = "financial")]
    [HttpPost("invoice/pay")]
    public Task<JobInvoiceDto> PayInvoice(
        [FromBody] JobInvoicePayRequest request,
        [FromServices] JobFinancialInvoiceService invoices,
        CancellationToken cancellationToken)
    {
        return invoices.PayAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Tab = "financial")]
    [HttpGet("invoices")]
    public Task<IReadOnlyList<JobInvoiceDto>> ListInvoices(
        [FromServices] JobFinancialInvoiceService invoices,
        CancellationToken cancellationToken)
    {
        return invoices.ListAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Tab = "financial")]
    [HttpPost("invoices/{id:guid}/undo")]
    public Task<JobInvoiceDto> UndoInvoice(
        Guid id,
        [FromServices] JobFinancialInvoiceService invoices,
        CancellationToken cancellationToken)
    {
        return invoices.UndoAsync(CurrentGroupId(), id, cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Tab = "financial")]
    [HttpGet("history")]
    public Task<IReadOnlyList<JobFinancialSnapshotDto>> GetHistory(
        [FromServices] JobFinancialService financial,
        CancellationToken cancellationToken)
    {
        return financial.GetHistoryAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Statistics, ReadFrom = [PermissionArea.JobApplication])]
    [HttpGet("statistics")]
    public Task<JobStatisticsBoardDto> GetStatistics(
        [FromServices] JobFinancialService financial,
        CancellationToken cancellationToken,
        [FromQuery] string? timeZone = null)
    {
        return financial.GetStatisticsAsync(CurrentGroupId(), cancellationToken, timeZone);
    }
}
