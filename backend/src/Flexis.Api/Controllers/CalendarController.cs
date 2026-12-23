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

    /// <summary>
    /// Background activity for the calendar: job fetch runs and generated resumes between <paramref name="from"/> and
    /// <paramref name="to"/> (at most 62 days). Each list is left out (null) when the member can't see its tab.
    /// </summary>
    [HttpGet("activity")]
    [PermissionArea(PermissionArea.JobApplication, Tab = "interviews")]
    public Task<CalendarActivityDto> GetActivity(
        [FromQuery] DateTimeOffset from,
        [FromQuery] DateTimeOffset to,
        [FromQuery] bool jobFetches,
        [FromQuery] bool resumes,
        [FromServices] CalendarActivityService activity,
        CancellationToken cancellationToken) =>
        activity.GetAsync(
            CurrentGroupId(),
            from,
            to,
            jobFetches && Access.TabLevel(PermissionArea.Automation, "sources") >= AccessLevel.View,
            resumes && Access.TabLevel(PermissionArea.JobApplication, "resume") >= AccessLevel.View,
            cancellationToken);

    /// <summary>Personal view settings: viewing the calendar is enough to change them.</summary>
    [HttpPut("settings")]
    [PermissionArea(PermissionArea.JobApplication, Level = AccessLevel.View)]
    public Task<CalendarSettingsDto> SaveSettings(
        [FromBody] CalendarSettingsDto request,
        [FromServices] CalendarSettingsService settings,
        CancellationToken cancellationToken) =>
        settings.SaveAsync(CurrentUserId(), request, cancellationToken);
}
