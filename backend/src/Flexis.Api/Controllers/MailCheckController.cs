using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[Route("api/mail-check")]
public sealed class MailCheckController : ControllerBase
{
    [HttpGet("mailbox")]
    public Task<MailMailboxStatusDto> GetMailbox(
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.GetStatusAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost("mailbox/gmail/start")]
    public Task<MailConnectStartDto> StartGmailMailbox(
        [FromBody] MailConnectStartRequest request,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.StartGmailConnectAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpPost("mailbox/outlook/start")]
    public Task<MailConnectStartDto> StartOutlookMailbox(
        [FromBody] MailConnectStartRequest request,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        return mailbox.StartOutlookConnectAsync(CurrentUserId(), request, cancellationToken);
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

    [HttpDelete("mailbox/{id:guid}")]
    public async Task<IActionResult> DisconnectMailbox(
        Guid id,
        [FromServices] MailConnectionService mailbox,
        CancellationToken cancellationToken)
    {
        await mailbox.DisconnectAsync(CurrentUserId(), id, cancellationToken);
        return NoContent();
    }

    [HttpGet("settings")]
    public Task<MailCheckSettingsDto> GetSettings(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetSettingsAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPut("settings")]
    public Task<MailCheckSettingsDto> UpdateSettings(
        [FromBody] MailCheckSettingsWriteRequest request,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.UpdateSettingsAsync(CurrentUserId(), request, cancellationToken);
    }

    [HttpGet("models")]
    public Task<MailCheckModelsDto> ListModels(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.ListModelsAsync(CurrentUserId(), cancellationToken);
    }

    [HttpPost("run")]
    public Task<MailCheckRunDto> Run(
        [FromBody] MailCheckRunRequest? request,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.RunAsync(
            CurrentUserId(),
            request ?? new MailCheckRunRequest(false, null, false),
            cancellationToken);
    }

    [HttpGet("run/progress")]
    public MailCheckRunProgressDto GetRunProgress([FromServices] MailCheckService mailCheck)
    {
        return mailCheck.GetRunProgress(CurrentUserId());
    }

    [HttpGet("inbox")]
    public Task<MailCheckInboxDto> GetInbox(
        [FromQuery] string? label,
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetInboxAsync(CurrentUserId(), label, cancellationToken);
    }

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
            CurrentUserId(), mailboxId, search, take <= 0 ? 50 : Math.Min(take, 100), cursor, cancellationToken);
    }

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
        return insights.GetInsightsAsync(CurrentUserId(), from, to, bucket, timeZone, mailboxId, cancellationToken);
    }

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
            CurrentUserId(), from, to, mailboxId, label, search, page, pageSize == 0 ? 25 : pageSize, cancellationToken);
    }

    [HttpGet("messages/{mailboxId:guid}/view")]
    public Task<MailMessageViewDto> ViewMessage(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] MailCheckInsightsService insights,
        CancellationToken cancellationToken)
    {
        return insights.GetMessageAsync(CurrentUserId(), mailboxId, id, cancellationToken);
    }

    [HttpGet("messages/{mailboxId:guid}/state")]
    public Task<MailMessageStateDto> MessageState(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] MailMessageActionService actions,
        CancellationToken cancellationToken)
    {
        return actions.GetStateAsync(CurrentUserId(), mailboxId, id, cancellationToken);
    }

    [HttpGet("messages/{mailboxId:guid}/application")]
    public Task<Flexis.Application.JobApplication.MailApplicationDto> MessageApplication(
        Guid mailboxId,
        [FromQuery] string id,
        [FromServices] Flexis.Application.JobApplication.JobApplicationTrackerService tracker,
        CancellationToken cancellationToken)
    {
        return tracker.FindForMailAsync(CurrentUserId(), mailboxId, id ?? string.Empty, cancellationToken);
    }

    [HttpPost("messages/{mailboxId:guid}/actions")]
    public Task<MailMessageStateDto> MessageAction(
        Guid mailboxId,
        [FromBody] MailMessageActionRequest request,
        [FromServices] MailMessageActionService actions,
        CancellationToken cancellationToken)
    {
        return actions.ActAsync(CurrentUserId(), mailboxId, request, cancellationToken);
    }

    [HttpGet("need-action")]
    public Task<MailCheckInboxDto> GetNeedActionInbox(
        [FromServices] MailCheckService mailCheck,
        CancellationToken cancellationToken)
    {
        return mailCheck.GetNeedActionInboxAsync(CurrentUserId(), cancellationToken);
    }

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
            CurrentUserId(),
            new MailCheckActionLogQuery(page, pageSize, source, action, mailboxId, q),
            cancellationToken);
    }

    [HttpGet("usage")]
    public Task<MailCheckUsageDto> GetUsage(
        [FromServices] MailCheckUsageService usage,
        CancellationToken cancellationToken)
    {
        return usage.GetUsageAsync(CurrentUserId(), cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var subject = User.FindFirstValue(ClaimTypes.NameIdentifier)
            ?? throw new AuthenticationFailedException("Session is no longer valid.");
        return Guid.Parse(subject);
    }
}
