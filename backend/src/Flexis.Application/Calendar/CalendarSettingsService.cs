using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Domain.Calendar;

namespace Flexis.Application.Calendar;

public interface ICalendarSettingsRepository
{
    Task<UserCalendarSettings?> GetAsync(Guid userId, CancellationToken cancellationToken);

    Task AddAsync(UserCalendarSettings settings, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}

/// <summary>A user's calendar preferences. Every field has a default, so older or partial JSON reads back whole.</summary>
public sealed record CalendarSettingsDto
{
    public static readonly IReadOnlyList<string> Views = ["month", "week", "workweek", "day", "agenda"];
    public static readonly IReadOnlyList<string> Themes = ["aurora", "ocean", "graphite", "sunset", "forest"];
    public static readonly IReadOnlyList<string> Densities = ["compact", "comfortable", "spacious"];
    public static readonly IReadOnlyList<string> ColorModes = ["status", "profile", "company"];
    public static readonly IReadOnlyList<int> AgendaRanges = [7, 14, 30, 60];

    public string DefaultView { get; init; } = "week";
    public int WeekStartsOn { get; init; } = 1;
    public string TimeFormat { get; init; } = "12h";
    public string TimeZoneSource { get; init; } = "group";
    public int DayStartHour { get; init; } = 7;
    public int DayEndHour { get; init; } = 21;
    public int WorkStartHour { get; init; } = 9;
    public int WorkEndHour { get; init; } = 18;
    public IReadOnlyList<int> WorkingDays { get; init; } = [1, 2, 3, 4, 5];
    public bool ShowWeekends { get; init; } = true;
    public string Density { get; init; } = "comfortable";
    public string ColorBy { get; init; } = "status";
    public string Theme { get; init; } = "aurora";
    public bool ShowSuggestions { get; init; } = true;
    public bool ShowFinished { get; init; } = true;
    public bool ShowCancelled { get; init; }
    public bool ShowWeekNumbers { get; init; }
    public int DefaultDurationMinutes { get; init; } = 60;
    public int SoonMinutes { get; init; } = 60;
    public int AgendaDays { get; init; } = 14;

    /// <summary>Background activity: job fetch runs, summarized per day / hour.</summary>
    public bool ShowJobFetches { get; init; } = true;

    /// <summary>Background activity: generated resumes, summarized per day / hour.</summary>
    public bool ShowResumes { get; init; } = true;

    /// <summary>Checks a saved request; throws <see cref="ValidationFailedException"/> with the first problem.</summary>
    public CalendarSettingsDto Validate()
    {
        static void Require(bool ok, string message)
        {
            if (!ok)
            {
                throw new ValidationFailedException(message);
            }
        }

        Require(Views.Contains(DefaultView), "Choose a default view.");
        Require(WeekStartsOn is 0 or 1 or 6, "The week starts on Sunday, Monday or Saturday.");
        Require(TimeFormat is "12h" or "24h", "Choose a 12-hour or 24-hour clock.");
        Require(TimeZoneSource is "group" or "device", "Choose the group's or this device's time zone.");
        Require(DayStartHour is >= 0 and <= 23 && DayEndHour is >= 1 and <= 24 && DayEndHour > DayStartHour,
            "Visible hours must end after they start.");
        Require(WorkStartHour is >= 0 and <= 23 && WorkEndHour is >= 1 and <= 24 && WorkEndHour > WorkStartHour,
            "Working hours must end after they start.");
        Require(WorkingDays.All(day => day is >= 0 and <= 6), "Working days are Sunday (0) to Saturday (6).");
        Require(Densities.Contains(Density), "Choose a density.");
        Require(ColorModes.Contains(ColorBy), "Color events by status, profile or company.");
        Require(Themes.Contains(Theme), "Choose a theme.");
        Require(DefaultDurationMinutes is >= 15 and <= 240, "Default length is 15 to 240 minutes.");
        Require(SoonMinutes is >= 0 and <= 240, "\"Starting soon\" is 0 to 240 minutes.");
        Require(AgendaRanges.Contains(AgendaDays), "Agenda shows 7, 14, 30 or 60 days.");
        return this with { WorkingDays = WorkingDays.Distinct().Order().ToList() };
    }

    /// <summary>Stored JSON read leniently: unknown or invalid values fall back to the defaults.</summary>
    public static CalendarSettingsDto FromJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new CalendarSettingsDto();
        }

        try
        {
            return (JsonSerializer.Deserialize<CalendarSettingsDto>(json, JsonOptions) ?? new CalendarSettingsDto()).Validate();
        }
        catch (Exception exception) when (exception is JsonException or ValidationFailedException)
        {
            return new CalendarSettingsDto();
        }
    }

    public string ToJson() => JsonSerializer.Serialize(this, JsonOptions);

    internal static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
}

public sealed class CalendarSettingsService
{
    private readonly ICalendarSettingsRepository _repository;

    public CalendarSettingsService(ICalendarSettingsRepository repository)
    {
        _repository = repository;
    }

    public async Task<CalendarSettingsDto> GetAsync(Guid userId, CancellationToken cancellationToken) =>
        CalendarSettingsDto.FromJson((await _repository.GetAsync(userId, cancellationToken))?.SettingsJson);

    public async Task<CalendarSettingsDto> SaveAsync(Guid userId, CalendarSettingsDto request, CancellationToken cancellationToken)
    {
        var settings = request.Validate();
        var now = DateTimeOffset.UtcNow;
        var stored = await _repository.GetAsync(userId, cancellationToken);
        if (stored is null)
        {
            stored = UserCalendarSettings.Create(userId, now);
            await _repository.AddAsync(stored, cancellationToken);
        }

        stored.Set(settings.ToJson(), now);
        await _repository.SaveChangesAsync(cancellationToken);
        return settings;
    }
}
