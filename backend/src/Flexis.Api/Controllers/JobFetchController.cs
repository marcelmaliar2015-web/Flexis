using Flexis.Api.Access;
using Flexis.Application.JobApplication.Fetch;
using Flexis.Application.JobApplication.Jobright;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Automation → Sources: job fetch feeds, search presets, engines and the company board directory (ADR 064).</summary>
[ApiController]
[PermissionArea(PermissionArea.Automation, ReadFrom = [PermissionArea.JobApplication])]
[Route("api/automation/fetch")]
public sealed class JobFetchController : FlexisControllerBase
{
    [HttpGet]
    public Task<FetchOverviewDto> Overview([FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.GetOverviewAsync(CurrentGroupId(), cancellationToken);

    [HttpGet("feeds")]
    public Task<IReadOnlyList<FetchFeedDto>> Feeds([FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.ListFeedsAsync(CurrentGroupId(), cancellationToken);

    [HttpGet("runs")]
    public Task<IReadOnlyList<FetchRunDto>> Runs(
        [FromQuery] Guid? feedId,
        [FromQuery] int? limit,
        [FromServices] JobFetchService fetch,
        CancellationToken cancellationToken) =>
        fetch.ListRunsAsync(CurrentGroupId(), feedId, limit ?? 30, cancellationToken);

    [PermissionArea(PermissionArea.Statistics, ReadFrom = [PermissionArea.JobApplication, PermissionArea.Automation])]
    [HttpGet("statistics")]
    public Task<FetchStatisticsDto> Statistics([FromServices] FetchStatisticsService statistics, CancellationToken cancellationToken) =>
        statistics.GetAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.Statistics, ReadFrom = [PermissionArea.JobApplication, PermissionArea.Automation])]
    [HttpGet("statistics/companies")]
    public Task<FetchCompanyStatisticsDto> CompanyStatistics([FromServices] FetchCompanyStatisticsService statistics, CancellationToken cancellationToken) =>
        statistics.GetAsync(CurrentGroupId(), cancellationToken);

    // Presets

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("presets")]
    public Task<FetchPresetDto> CreatePreset([FromBody] FetchPresetRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.CreatePresetAsync(CurrentGroupId(), request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPut("presets/{presetId:guid}")]
    public Task<FetchPresetDto> UpdatePreset(Guid presetId, [FromBody] FetchPresetRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.UpdatePresetAsync(CurrentGroupId(), presetId, request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("presets/{presetId:guid}/duplicate")]
    public Task<FetchPresetDto> DuplicatePreset(Guid presetId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.DuplicatePresetAsync(CurrentGroupId(), presetId, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpDelete("presets/{presetId:guid}")]
    public async Task<IActionResult> DeletePreset(Guid presetId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken)
    {
        await fetch.DeletePresetAsync(CurrentGroupId(), presetId, cancellationToken);
        return NoContent();
    }

    // Feeds

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("feeds")]
    public Task<FetchFeedDto> CreateFeed([FromBody] FetchFeedRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.CreateFeedAsync(CurrentGroupId(), request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPut("feeds/{feedId:guid}")]
    public Task<FetchFeedDto> UpdateFeed(Guid feedId, [FromBody] FetchFeedRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.UpdateFeedAsync(CurrentGroupId(), feedId, request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpDelete("feeds/{feedId:guid}")]
    public async Task<IActionResult> DeleteFeed(Guid feedId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken)
    {
        await fetch.DeleteFeedAsync(CurrentGroupId(), feedId, cancellationToken);
        return NoContent();
    }

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("feeds/{feedId:guid}/run")]
    public Task<FetchFeedDto> Run(Guid feedId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.RequestRunAsync(CurrentGroupId(), feedId, preview: false, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("feeds/{feedId:guid}/preview")]
    public Task<FetchFeedDto> Preview(Guid feedId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.RequestRunAsync(CurrentGroupId(), feedId, preview: true, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("feeds/{feedId:guid}/cancel")]
    public Task<FetchFeedDto> CancelRun(Guid feedId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.CancelRunAsync(CurrentGroupId(), feedId, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpDelete("feeds/{feedId:guid}/history")]
    public Task<FetchFeedDto> ClearHistory(Guid feedId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.ClearHistoryAsync(CurrentGroupId(), feedId, cancellationToken);

    // Company boards

    [HttpGet("boards")]
    public Task<IReadOnlyList<FetchBoardDto>> Boards([FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.ListBoardsAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("boards")]
    public Task<FetchBoardDto> AddBoard([FromBody] FetchBoardAddRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.AddBoardAsync(CurrentGroupId(), request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("boards/discover")]
    public Task<FetchBoardDiscoveryDto> DiscoverBoards([FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.DiscoverBoardsAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPut("boards/{boardId:guid}")]
    public Task<FetchBoardDto> UpdateBoard(Guid boardId, [FromBody] FetchBoardUpdateRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.UpdateBoardAsync(CurrentGroupId(), boardId, request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpPost("boards/bulk")]
    public Task<FetchBoardBulkResult> BulkBoards([FromBody] FetchBoardBulkRequest request, [FromServices] JobFetchService fetch, CancellationToken cancellationToken) =>
        fetch.BulkBoardsAsync(CurrentGroupId(), request, cancellationToken);

    [PermissionArea(PermissionArea.Automation, Tab = "sources")]
    [HttpDelete("boards/{boardId:guid}")]
    public async Task<IActionResult> DeleteBoard(Guid boardId, [FromServices] JobFetchService fetch, CancellationToken cancellationToken)
    {
        await fetch.DeleteBoardAsync(CurrentGroupId(), boardId, cancellationToken);
        return NoContent();
    }

    // jobright account (writes need Integrations, like other connected accounts)

    [HttpGet("jobright")]
    public Task<JobrightAccountDto> Jobright([FromServices] JobrightAccountService jobright, CancellationToken cancellationToken) =>
        jobright.GetAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.Integrations, ReadFrom = [PermissionArea.Automation])]
    [HttpPut("jobright/session")]
    public Task<JobrightAccountDto> SaveSession([FromBody] JobrightSessionRequest request, [FromServices] JobrightAccountService jobright, CancellationToken cancellationToken) =>
        jobright.SaveSessionAsync(CurrentGroupId(), request, cancellationToken);

    [PermissionArea(PermissionArea.Integrations, ReadFrom = [PermissionArea.Automation])]
    [HttpPost("jobright/session/check")]
    public Task<JobrightAccountDto> CheckSession([FromServices] JobrightAccountService jobright, CancellationToken cancellationToken) =>
        jobright.CheckSessionAsync(CurrentGroupId(), cancellationToken);

    [PermissionArea(PermissionArea.Integrations, ReadFrom = [PermissionArea.Automation])]
    [HttpDelete("jobright/session")]
    public Task<JobrightAccountDto> ClearSession([FromServices] JobrightAccountService jobright, CancellationToken cancellationToken) =>
        jobright.ClearSessionAsync(CurrentGroupId(), cancellationToken);
}
