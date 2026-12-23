using Flexis.Api.Access;
using Flexis.Application.Calendar;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>The interview calendar's per-user view settings (the interviews themselves come from Job Application).</summary>
[ApiController]
[PermissionArea(PermissionArea.JobApplication)]
[Route("api/calendar")]
public sealed class CalendarController : FlexisControllerBase
{
    [HttpGet("settings")]
    public Task<CalendarSettingsDto> GetSettings([FromServices] CalendarSettingsService settings, CancellationToken cancellationToken) =>
        settings.GetAsync(CurrentUserId(), cancellationToken);

    /// <summary>Personal view settings: viewing the calendar is enough to change them.</summary>
    [HttpPut("settings")]
    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View)]
    public Task<CalendarSettingsDto> SaveSettings(
        [FromBody] CalendarSettingsDto request,
        [FromServices] CalendarSettingsService settings,
        CancellationToken cancellationToken) =>
        settings.SaveAsync(CurrentUserId(), request, cancellationToken);
}
