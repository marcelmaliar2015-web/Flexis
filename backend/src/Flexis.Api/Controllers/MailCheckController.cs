using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.MailCheck)]
[Route("api/mail-check")]
public sealed class MailCheckController : FlexisControllerBase
{
    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Integrations, PermissionArea.Automation])]
    [HttpGet("mailbox")]
    public Task<MailMailboxStatusDto> GetMailbox(
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.GetStatusAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPost("mailbox/gmail/start")]
    public Task<MailConnectStartDto> StartGmailMailbox(
        [FromBody] MailConnectStartRequest request,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.StartGmailConnectAsync(CurrentGroupId(), request, cancellationToken);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPost("mailbox/outlook/start")]
    public Task<MailConnectStartDto> StartOutlookMailbox(
        [FromBody] MailConnectStartRequest request,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.StartOutlookConnectAsync(CurrentGroupId(), request, cancellationToken);
    }

    [AllowAnonymous]
    [HttpGet("mailbox/outlook/callback")]
    public async Task<IActionResult> CompleteOutlookMailbox(
        [FromQuery] string? code,
        [FromQuery] string? state,
        [FromQuery] string? error,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        var redirectUrl = await mailbox.CompleteOutlookCallbackAsync(code, state, error, cancellationToken);
        return Redirect(redirectUrl);
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpDelete("mailbox/{id:guid}")]
    public async Task<IActionResult> DisconnectMailbox(
        Guid id,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        await mailbox.DisconnectAsync(CurrentGroupId(), id, cancellationToken);
        return NoContent();
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics, PermissionArea.Automation])]
    [HttpGet("settings")]
    public Task<MailCheckSettingsDto> GetSettings(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetSettingsAsync(CurrentGroupId(), cancellationToken);
    }

    [HttpPut("settings")]
    public Task<MailCheckSettingsDto> UpdateSettings(
        [FromBody] MailCheckSettingsWriteRequest request,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.UpdateSettingsAsync(CurrentGroupId(), request, cancellationToken);
    }

    [HttpGet("models")]
    public Task<MailCheckModelsDto> ListModels(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.ListModelsAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, Tab = "check")]
    [HttpPost("run")]
    public Task<MailCheckRunDto> Run(
        [FromBody] MailCheckRunRequest? request,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.RunAsync(
            CurrentGroupId(),
            request ?? new MailCheckRunRequest(false, null, false),
            cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Automation])]
    [HttpGet("run/progress")]
    public MailCheckRunProgressDto GetRunProgress([FromServices] MailCheckService mailCheck)
    {
        return mailCheck.GetRunProgress(CurrentGroupId());
    }

    [PermissionArea(PermissionArea.MailCheck, Tab = "inbox")]
    [HttpGet("inbox")]
    public Task<MailCheckInboxDto> GetInbox(
        [FromQuery] string? label,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetInboxAsync(CurrentGroupId(), label, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, Tab = "deleted")]
    [HttpGet("trash")]
    public Task<MailCheckTrashDto> GetTrash(
        [FromQuery] Guid? mailboxId,
        [FromQuery] string? search,
        [FromQuery] int take,
        [FromQuery] string? cursor,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetTrashAsync(
            CurrentGroupId(), mailboxId, search, take <= 0 ? 50 : Math.Min(take, 100), cursor, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics])]
    [HttpGet("insights")]
    public Task<MailInsightsDto> GetInsights(
        [FromQuery] DateTimeOffset from,
        [FromQuery] DateTimeOffset to,
        [FromQuery] string? bucket,
        [FromQuery] string? timeZone,
        [FromQuery] Guid? mailboxId,
        [FromServices] MailCheckInsightsService insights,
        CancellationToken cancellationToken)
    {
        return insights.GetInsightsAsync(CurrentGroupId(), from, to, bucket, timeZone, mailboxId, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics])]
    [HttpGet("messages")]
    public Task<MailListDto> ListMessages(
        [FromQuery] DateTimeOffset from,
        [FromQuery] DateTimeOffset to,
        [FromQuery] Guid? mailboxId,
        [FromQuery] string? label,
        [FromQuery] string? search,
        [FromQuery] int page,
        [FromQuery] int pageSize,
        [FromServices] MailCheckInsightsService insights,
        CancellationToken cancellationToken)
    {
        return insights.ListMessagesAsync(
            CurrentGroupId(), from, to, mailboxId, label, search, page, pageSize == 0 ? 25 : pageSize, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics])]
    [HttpGet("messages/{mailboxId:guid}/view")]
    public Task<MailMessageViewDto> ViewMessage(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] MailCheckInsightsService insights,
        CancellationToken cancellationToken)
    {
        return insights.GetMessageAsync(CurrentGroupId(), mailboxId, id, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics])]
    [HttpGet("messages/{mailboxId:guid}/state")]
    public Task<MailMessageStateDto> MessageState(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] MailMessageActionService actions,
        CancellationToken cancellationToken)
    {
        return actions.GetStateAsync(CurrentGroupId(), mailboxId, id, cancellationToken);
    }

    [PermissionArea(PermissionArea.MailCheck, ReadFrom = [PermissionArea.Statistics])]
    [HttpGet("messages/{mailboxId:guid}/application")]
    public Task<Flexis.Application.JobApplication.MailApplicationDto> MessageApplication(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] Flexis.Application.JobApplication.JobApplicationTrackerService tracker,
        CancellationToken cancellationToken)
    {
        return tracker.FindForMailAsync(CurrentGroupId(), mailboxId, id ?? string.Empty, cancellationToken);
    }

    [HttpPost("messages/{mailboxId:guid}/actions")]
    public Task<MailMessageStateDto> MessageAction(
        Guid mailboxId,
        [FromBody] MailMessageActionRequest request,
        [FromServices] MailMessageActionService actions,
        CancellationToken cancellationToken)
    {
        return actions.ActAsync(CurrentGroupId(), mailboxId, request, cancellationToken);
    }

    [HttpGet("need-action")]
    public Task<MailCheckInboxDto> GetNeedActionInbox(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetNeedActionInboxAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.Logs, Tab = "mail-check")]
    [HttpGet("logs")]
    public Task<MailCheckActionLogPageDto> ListLogs(
        [FromQuery] int page,
        [FromQuery] int pageSize,
        [FromQuery] string? source,
        [FromQuery] string? action,
        [FromQuery] Guid? mailboxId,
        [FromQuery] string? q,
        [FromServices] MailCheckActionLogService logs,
        CancellationToken cancellationToken)
    {
        return logs.ListAsync(
            CurrentGroupId(),
            new MailCheckActionLogQuery(page, pageSize, source, action, mailboxId, q),
            cancellationToken);
    }

    [PermissionArea(PermissionArea.Usage, ReadFrom = [PermissionArea.MailCheck])]
    [HttpGet("usage")]
    public Task<MailCheckUsageDto> GetUsage(
        [FromServices] MailCheckUsageService usage,
        CancellationToken cancellationToken)
    {
        return usage.GetUsageAsync(CurrentGroupId(), cancellationToken);
    }
}
