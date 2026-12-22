using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Flexis.Api.Access;
using Flexis.Application.Assistant;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>
/// Floating assistant (ADR 062): fast Search (no AI) and Ask AI (server-side tool loop streamed as SSE).
/// Search and chat need View on Job Application; settings need Integrations (View to read, Edit to change/test).
/// </summary>
[ApiController]
[Route("api/assistant")]
[PermissionArea(PermissionArea.JobApplication)]
public sealed class AssistantController : FlexisControllerBase
{
    private static readonly JsonSerializerOptions EventJson = new(JsonSerializerDefaults.Web)
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        Converters = { new JsonStringEnumConverter() }
    };

    private static readonly TimeSpan HeartbeatInterval = TimeSpan.FromSeconds(15);

    [HttpGet("meta")]
    public Task<AssistantSearchMetaDto> Meta(
        [FromServices] AssistantSearchService search,
        CancellationToken cancellationToken) =>
        search.MetaAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View)]
    [HttpPost("search")]
    public Task<AssistantSearchResultDto> Search(
        [FromBody] AssistantSearchRequest request,
        [FromServices] AssistantSearchService search,
        CancellationToken cancellationToken) =>
        search.SearchAsync(CurrentGroupId(), request, cancellationToken);

    [HttpGet("status")]
    public Task<AssistantStatusDto> Status(
        [FromServices] AssistantChatService chat,
        CancellationToken cancellationToken) =>
        chat.StatusAsync(Caller(), cancellationToken);

    /// <summary>
    /// Server-Sent Events: <c>tool</c>, <c>delta</c>, <c>results</c>, <c>done</c>, <c>error</c> (payloads in
    /// AssistantContracts). Closing the request cancels the upstream model call.
    /// </summary>
    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View)]
    [HttpPost("chat")]
    public async Task Chat(
        [FromBody] AssistantChatRequest request,
        [FromServices] AssistantChatService chat,
        CancellationToken cancellationToken)
    {
        var caller = Caller();
        Response.StatusCode = StatusCodes.Status200OK;
        Response.ContentType = "text/event-stream; charset=utf-8";
        Response.Headers.CacheControl = "no-cache, no-transform";
        Response.Headers["X-Accel-Buffering"] = "no";
        HttpContext.Features.Get<IHttpResponseBodyFeature>()?.DisableBuffering();
        await Response.StartAsync(cancellationToken);

        using var writeLock = new SemaphoreSlim(1, 1);
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);

        async Task WriteAsync(string chunk)
        {
            await writeLock.WaitAsync(cancellationToken);
            try
            {
                await Response.Body.WriteAsync(Encoding.UTF8.GetBytes(chunk), cancellationToken);
                await Response.Body.FlushAsync(cancellationToken);
            }
            finally
            {
                writeLock.Release();
            }
        }

        // Comments keep proxies from closing the stream while a tool or the model is busy.
        var heartbeat = Task.Run(async () =>
        {
            try
            {
                while (!stop.Token.IsCancellationRequested)
                {
                    await Task.Delay(HeartbeatInterval, stop.Token);
                    await WriteAsync(": ping\n\n");
                }
            }
            catch (OperationCanceledException)
            {
            }
        }, CancellationToken.None);

        try
        {
            await chat.RunAsync(
                caller,
                request,
                item => WriteAsync($"event: {item.Name}\ndata: {JsonSerializer.Serialize(item.Payload, item.Payload.GetType(), EventJson)}\n\n"),
                cancellationToken);
        }
        catch (OperationCanceledException) when (cancellationToken.IsCancellationRequested)
        {
            // The browser went away; nothing left to send.
        }
        finally
        {
            await stop.CancelAsync();
            await heartbeat;
        }
    }

    [PermissionArea(PermissionArea.Integrations)]
    [HttpGet("settings")]
    public Task<AssistantSettingsDto> GetSettings(
        [FromServices] AssistantSettingsService settings,
        CancellationToken cancellationToken) =>
        settings.GetAsync(CurrentGroupId(), Access.Level(PermissionArea.Integrations) >= AccessLevel.Edit, cancellationToken);

    [PermissionArea(PermissionArea.Integrations)]
    [HttpPut("settings")]
    public Task<AssistantSettingsDto> UpdateSettings(
        [FromBody] AssistantSettingsUpdate update,
        [FromServices] AssistantSettingsService settings,
        CancellationToken cancellationToken) =>
        settings.UpdateAsync(CurrentGroupId(), CurrentUserId(), update, cancellationToken);

    /// <summary>Runs a sample question with the saved settings (works while Ask AI is off) and reports latency and cost.</summary>
    [PermissionArea(PermissionArea.Integrations)]
    [HttpPost("settings/test")]
    public Task<AssistantTestResultDto> TestSettings(
        [FromServices] AssistantChatService chat,
        CancellationToken cancellationToken) =>
        chat.TestAsync(Caller(), cancellationToken);

    private AssistantCaller Caller() => new(CurrentGroupId(), CurrentUserId(), Access.Permissions);
}
