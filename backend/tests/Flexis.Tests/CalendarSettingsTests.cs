using Flexis.Application.Calendar;
using Flexis.Application.Common;
using Xunit;

namespace Flexis.Tests;

public sealed class CalendarSettingsTests
{
    [Fact]
    public void Defaults_are_valid_and_round_trip()
    {
        var settings = new CalendarSettingsDto().Validate();
        Assert.Equal(settings.ToJson(), CalendarSettingsDto.FromJson(settings.ToJson()).ToJson());
        Assert.Equal("week", settings.DefaultView);
        Assert.Equal([1, 2, 3, 4, 5], settings.WorkingDays);
    }

    [Fact]
    public void Partial_or_broken_json_falls_back_to_defaults()
    {
        Assert.Equal("month", CalendarSettingsDto.FromJson("""{"defaultView":"month"}""").DefaultView);
        Assert.Equal(60, CalendarSettingsDto.FromJson("""{"defaultView":"month"}""").DefaultDurationMinutes);
        Assert.Equal("week", CalendarSettingsDto.FromJson("not json").DefaultView);
        Assert.Equal("week", CalendarSettingsDto.FromJson("""{"defaultView":"year"}""").DefaultView);
        Assert.Equal("week", CalendarSettingsDto.FromJson(null).DefaultView);
    }

    [Fact]
    public void Working_days_are_sorted_and_deduplicated()
    {
        var settings = new CalendarSettingsDto { WorkingDays = [5, 1, 1, 3] }.Validate();
        Assert.Equal([1, 3, 5], settings.WorkingDays);
    }

    [Theory]
    [InlineData("view")]
    [InlineData("week")]
    [InlineData("hours")]
    [InlineData("work")]
    [InlineData("day")]
    [InlineData("theme")]
    [InlineData("duration")]
    [InlineData("soon")]
    [InlineData("agenda")]
    public void Invalid_values_are_refused(string field)
    {
        var bad = field switch
        {
            "view" => new CalendarSettingsDto { DefaultView = "year" },
            "week" => new CalendarSettingsDto { WeekStartsOn = 3 },
            "hours" => new CalendarSettingsDto { DayStartHour = 20, DayEndHour = 8 },
            "work" => new CalendarSettingsDto { WorkStartHour = 9, WorkEndHour = 9 },
            "day" => new CalendarSettingsDto { WorkingDays = [7] },
            "theme" => new CalendarSettingsDto { Theme = "neon" },
            "duration" => new CalendarSettingsDto { DefaultDurationMinutes = 5 },
            "soon" => new CalendarSettingsDto { SoonMinutes = 500 },
            _ => new CalendarSettingsDto { AgendaDays = 10 },
        };
        Assert.Throws<ValidationFailedException>(() => bad.Validate());
    }
}
