using System.Security.Claims;
using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Api.Access;
using Flexis.Application.Desktop;
using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>
/// Flexis Desktop (ADR 060). Three kinds of caller: anyone (info, pairing, installers and update checks), a paired
/// device (Device scheme: its profile, recent mail and the live event stream), and the signed-in user in the web app
/// (approve pairings, list and revoke devices). CI publishes releases with a separate publish token.
/// </summary>
[ApiController]
[UserScoped]
[Route("api/desktop")]
public sealed class DesktopController : ControllerBase
{
    private const string DeviceOnly = DeviceAuthenticationHandler.SchemeName;
    private static readonly JsonSerializerOptions StreamJson = new(JsonSerializerDefaults.Web);
    private static readonly TimeSpan StreamPoll = TimeSpan.FromSeconds(3);
    private static readonly TimeSpan StreamPing = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan StreamDeviceCheck = TimeSpan.FromSeconds(30);
    private const int StreamBacklog = 50;

    private readonly DesktopService _desktop;
    private readonly GroupAccessResolver _access;
    private readonly IConfiguration _configuration;

    public DesktopController(DesktopService desktop, GroupAccessResolver access, IConfiguration configuration)
    {
        _desktop = desktop;
        _access = access;
        _configuration = configuration;
    }

    // ---- Anyone --------------------------------------------------------------------------------------------------

    [AllowAnonymous]
    [HttpGet("info")]
    public Task<DesktopInfoDto> Info(CancellationToken cancellationToken)
    {
        var name = _configuration["Desktop:ServerName"];
        return _desktop.GetInfoAsync(
            string.IsNullOrWhiteSpace(name) ? new Uri(BaseUrl).Host : name,
            _configuration["Desktop:MinimumVersion"],
            cancellationToken);
    }

    [AllowAnonymous]
    [HttpPost("pair/start")]
    public Task<DesktopPairStartDto> StartPairing([FromBody] DesktopPairStartRequest request, CancellationToken cancellationToken)
    {
        return _desktop.StartPairingAsync(request, RequestContext.ClientIp(Request), BaseUrl, cancellationToken);
    }

    [AllowAnonymous]
    [HttpPost("pair/poll")]
    public Task<DesktopPairPollDto> PollPairing([FromBody] DesktopPairPollRequest request, CancellationToken cancellationToken)
    {
        return _desktop.PollPairingAsync(request, RequestContext.ClientIp(Request), cancellationToken);
    }

    /// <summary>Tauri updater endpoint: 204 when up to date.</summary>
    [AllowAnonymous]
    [HttpGet("updates/{target}/{arch}/{currentVersion}")]
    public async Task<IActionResult> CheckUpdate(string target, string arch, string currentVersion, CancellationToken cancellationToken)
    {
        if (!string.Equals(target, "windows", StringComparison.OrdinalIgnoreCase))
        {
            return NoContent();
        }

        var update = await _desktop.CheckUpdateAsync(
            currentVersion, BaseUrl, _configuration["Desktop:MinimumVersion"], cancellationToken);
        return update is null ? NoContent() : Ok(update);
    }

    [AllowAnonymous]
    [HttpGet("releases/{version}/{file}")]
    public IActionResult DownloadInstaller(string version, string file)
    {
        var stream = _desktop.OpenInstaller(version, file);
        return stream is null
            ? NotFound()
            : File(stream, "application/vnd.microsoft.portable-executable", file, enableRangeProcessing: true);
    }

    [AllowAnonymous]
    [HttpGet("download")]
    public async Task<IActionResult> DownloadLatest(CancellationToken cancellationToken)
    {
        var url = await _desktop.LatestDownloadUrlAsync(BaseUrl, cancellationToken);
        return url is null ? NotFound() : Redirect(url);
    }

    /// <summary>CI upload of a new version (Authorization: Publish &lt;token&gt;).</summary>
    [AllowAnonymous]
    [HttpPost("releases")]
    [RequestSizeLimit(200_000_000)]
    [RequestFormLimits(MultipartBodyLengthLimit = 200_000_000)]
    public async Task<IActionResult> Publish(
        [FromForm] string version,
        [FromForm] string? notes,
        [FromForm] string signature,
        [FromForm] bool? critical,
        IFormFile installer,
        CancellationToken cancellationToken)
    {
        var expected = _configuration["Desktop:PublishTokenSha256"];
        var header = Request.Headers.Authorization.ToString();
        const string prefix = "Publish ";
        if (string.IsNullOrWhiteSpace(expected)
            || !header.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)
            || !DesktopSecrets.Matches(header[prefix.Length..].Trim(), expected))
        {
            return Unauthorized();
        }

        await using var stream = installer.OpenReadStream();
        await _desktop.PublishAsync(
            version, notes ?? string.Empty, installer.FileName, stream, signature, critical ?? false, cancellationToken);
        return NoContent();
    }

    // ---- The paired device ---------------------------------------------------------------------------------------

    [Authorize(AuthenticationSchemes = DeviceOnly)]
    [HttpGet("me")]
    public Task<DesktopMeDto> Me(CancellationToken cancellationToken)
    {
        return _desktop.GetMeAsync(CurrentUserId(), CurrentDeviceId(), cancellationToken);
    }

    [Authorize(AuthenticationSchemes = DeviceOnly)]
    [HttpDelete("me")]
    public async Task<IActionResult> SignOutDevice(CancellationToken cancellationToken)
    {
        await _desktop.RevokeDeviceAsync(CurrentUserId(), CurrentDeviceId(), cancellationToken);
        return NoContent();
    }

    [Authorize(AuthenticationSchemes = DeviceOnly)]
    [HttpGet("recent")]
    public async Task<DesktopRecentDto> Recent([FromQuery] int take, CancellationToken cancellationToken)
    {
        var groups = await MailGroupsAsync(cancellationToken);
        return await _desktop.GetRecentAsync(groups, take <= 0 ? 30 : take, BaseUrl, cancellationToken);
    }

    /// <summary>Live stream of labelled mail (Server-Sent Events). See ADR 060 for the event names.</summary>
    [Authorize(AuthenticationSchemes = DeviceOnly)]
    [HttpGet("events")]
    public async Task Events([FromQuery] string? since, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        var deviceId = CurrentDeviceId();
        var baseUrl = BaseUrl;
        Response.Headers.ContentType = "text/event-stream";
        Response.Headers.CacheControl = "no-cache, no-transform";
        Response.Headers["X-Accel-Buffering"] = "no"; // nginx: pass events through at once

        var groups = await MailGroupsAsync(cancellationToken);
        var latest = await _desktop.GetLatestSequenceAsync(groups, cancellationToken);
        var requested = DesktopService.ParseCursor(since ?? Request.Headers["Last-Event-ID"].ToString());
        // Resume after the app's last event, but never replay more than the last few (or anything "from the future").
        var cursor = requested is long from && from <= latest ? Math.Max(from, latest - StreamBacklog) : latest;

        await WriteEventAsync("ready", null, new { cursor = latest.ToString() }, cancellationToken);
        var lastWrite = DateTimeOffset.UtcNow;
        var lastDeviceCheck = DateTimeOffset.UtcNow;
        try
        {
            while (!cancellationToken.IsCancellationRequested)
            {
                foreach (var item in await _desktop.ListEventsAfterAsync(groups, cursor, StreamBacklog, baseUrl, cancellationToken))
                {
                    await WriteEventAsync("mail", item.Cursor, item, cancellationToken);
                    cursor = long.Parse(item.Cursor);
                    lastWrite = DateTimeOffset.UtcNow;
                }

                var now = DateTimeOffset.UtcNow;
                if (now - lastDeviceCheck >= StreamDeviceCheck)
                {
                    lastDeviceCheck = now;
                    if (!await _desktop.IsDeviceActiveAsync(deviceId, cancellationToken))
                    {
                        await WriteEventAsync("revoked", null, new { reason = "This device was signed out of Flexis." }, cancellationToken);
                        return;
                    }

                    await _desktop.TouchDeviceAsync(userId, deviceId, cancellationToken);
                    // Memberships and permissions can change while the stream is open.
                    groups = await MailGroupsAsync(cancellationToken);
                }

                if (now - lastWrite >= StreamPing)
                {
                    await Response.WriteAsync(": ping\n\n", cancellationToken);
                    await Response.Body.FlushAsync(cancellationToken);
                    lastWrite = now;
                }

                await Task.Delay(StreamPoll, cancellationToken);
            }
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // The app disconnected.
        }
    }

    // ---- The signed-in user (web app) ----------------------------------------------------------------------------

    [HttpGet("pair/{userCode}")]
    public Task<DesktopPairingRequestDto> GetPairing(string userCode, CancellationToken cancellationToken)
    {
        return _desktop.GetPairingRequestAsync(userCode, cancellationToken);
    }

    // A device paired while impersonating would keep the user's mail after the session ends.
    [NotWhileImpersonating]
    [HttpPost("pair/{userCode}/approve")]
    public Task<DesktopPairingRequestDto> Approve(string userCode, CancellationToken cancellationToken)
    {
        return _desktop.DecidePairingAsync(CurrentUserId(), userCode, approve: true, cancellationToken);
    }

    [HttpPost("pair/{userCode}/deny")]
    public Task<DesktopPairingRequestDto> Deny(string userCode, CancellationToken cancellationToken)
    {
        return _desktop.DecidePairingAsync(CurrentUserId(), userCode, approve: false, cancellationToken);
    }

    [HttpGet("devices")]
    public Task<IReadOnlyList<DesktopDeviceDto>> Devices(CancellationToken cancellationToken)
    {
        return _desktop.ListDevicesAsync(CurrentUserId(), cancellationToken);
    }

    [HttpDelete("devices/{id:guid}")]
    public async Task<IActionResult> Revoke(Guid id, CancellationToken cancellationToken)
    {
        await _desktop.RevokeDeviceAsync(CurrentUserId(), id, cancellationToken);
        return NoContent();
    }

    [HttpGet("releases")]
    public Task<IReadOnlyList<DesktopReleaseDto>> Releases(CancellationToken cancellationToken)
    {
        return _desktop.ListReleasesAsync(BaseUrl, cancellationToken);
    }

    private string BaseUrl => RequestContext.PublicBaseUrl(Request);

    private async Task WriteEventAsync(string name, string? id, object data, CancellationToken cancellationToken)
    {
        var payload = $"event: {name}\n{(id is null ? string.Empty : $"id: {id}\n")}data: {JsonSerializer.Serialize(data, StreamJson)}\n\n";
        await Response.WriteAsync(payload, cancellationToken);
        await Response.Body.FlushAsync(cancellationToken);
    }

    private Guid CurrentUserId()
    {
        var value = User.FindFirstValue(ClaimTypes.NameIdentifier);
        return Guid.TryParse(value, out var userId) ? userId : throw new UnauthorizedAccessException();
    }

    /// <summary>The device user's groups where they can view Mail Check (ADR 061): their devices get those mails.</summary>
    private Task<IReadOnlyList<Guid>> MailGroupsAsync(CancellationToken cancellationToken) =>
        _access.ListGroupsWithAsync(CurrentUserId(), PermissionArea.MailCheck, AccessLevel.View, cancellationToken);

    private Guid CurrentDeviceId()
    {
        var value = User.FindFirstValue(DeviceAuthenticationHandler.DeviceIdClaim);
        return Guid.TryParse(value, out var deviceId) ? deviceId : throw new UnauthorizedAccessException();
    }
}
