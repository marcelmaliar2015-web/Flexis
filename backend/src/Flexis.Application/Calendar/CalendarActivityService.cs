using Flexis.Application.Common;

namespace Flexis.Application.Calendar;

/// <summary>A job fetch run in the calendar (previews excluded).</summary>
public sealed record CalendarJobFetchDto(
    Guid Id,
    DateTimeOffset At,
    DateTimeOffset FinishedAt,
    string FeedName,
    string Trigger,
    string Status,
    int Read,
    int Added);

/// <summary>One generated (or failed) resume in the calendar.</summary>
public sealed record CalendarResumeDto(
    Guid Id,
    DateTimeOffset At,
    Guid ProfileId,
    string Company,
    string Position,
    bool Succeeded,
    string Url);

/// <summary>Background activity for a calendar range. A list is null when the member may not see it.</summary>
public sealed record CalendarActivityDto(
    IReadOnlyList<CalendarJobFetchDto>? JobFetches,
    IReadOnlyList<CalendarResumeDto>? Resumes);

public interface ICalendarActivityRepository
{
    Task<IReadOnlyList<CalendarJobFetchDto>> ListJobFetchesAsync(Guid userId, DateTimeOffset from, DateTimeOffset to, int limit, CancellationToken cancellationToken);

    Task<IReadOnlyList<CalendarResumeDto>> ListResumesAsync(Guid userId, DateTimeOffset from, DateTimeOffset to, int limit, CancellationToken cancellationToken);
}

public sealed class CalendarActivityService
{
    /// <summary>Longest range one request may ask for (a 6-week month grid plus slack).</summary>
    public static readonly TimeSpan MaxRange = TimeSpan.FromDays(62);

    /// <summary>Safety cap per list; a month of hourly fetches is ~750 runs, a busy month of resumes a few thousand.</summary>
    public const int MaxItems = 5000;

    private readonly ICalendarActivityRepository _repository;

    public CalendarActivityService(ICalendarActivityRepository repository)
    {
        _repository = repository;
    }

    public async Task<CalendarActivityDto> GetAsync(
        Guid userId,
        DateTimeOffset from,
        DateTimeOffset to,
        bool jobFetches,
        bool resumes,
        CancellationToken cancellationToken)
    {
        if (to <= from)
        {
            throw new ValidationFailedException("The range must end after it starts.");
        }

        if (to - from > MaxRange)
        {
            throw new ValidationFailedException($"Ask for at most {MaxRange.TotalDays:0} days at a time.");
        }

        return new CalendarActivityDto(
            jobFetches ? await _repository.ListJobFetchesAsync(userId, from, to, MaxItems, cancellationToken) : null,
            resumes ? await _repository.ListResumesAsync(userId, from, to, MaxItems, cancellationToken) : null);
    }
}
