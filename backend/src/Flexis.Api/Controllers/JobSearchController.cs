using Flexis.Domain.Groups;
using Flexis.Api.Access;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[PermissionArea(PermissionArea.JobApplication, Tab = "search")]
[Route("api/job-application/search")]
public sealed class JobSearchController : FlexisControllerBase
{
    [HttpGet]
    public Task<JobSearchMetaDto> GetMeta(
        [FromServices] JobListingSearchService search,
        CancellationToken cancellationToken)
    {
        return search.GetMetaAsync(CurrentGroupId(), cancellationToken);
    }

    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View, Tab = "search")]
    [HttpPost]
    public Task<JobSearchResultDto> Search(
        [FromBody] JobSearchRequest request,
        [FromServices] JobListingSearchService search,
        CancellationToken cancellationToken)
    {
        return search.SearchAsync(CurrentGroupId(), request, cancellationToken);
    }
}
