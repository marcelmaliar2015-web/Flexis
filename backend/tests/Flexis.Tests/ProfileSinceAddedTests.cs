using Flexis.Application.JobApplication;
using Xunit;

namespace Flexis.Tests;

public sealed class ProfileSinceAddedTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);

    [Fact]
    public void Applied_rows_show_time_from_added_to_applied()
    {
        var added = Now.AddHours(-10);
        Assert.Equal("Applied after 3 h 10 min", ProfileSinceAdded.Text(added, true, added.AddMinutes(190.8), Now));
        Assert.Equal("Applied after 45 min", ProfileSinceAdded.Text(added, true, added.AddMinutes(45), Now));
        Assert.Equal("Applied after 2 d 4 h", ProfileSinceAdded.Text(added, true, added.AddHours(52.5), Now));
    }

    [Fact]
    public void Applied_rows_without_a_usable_applied_time_just_say_applied()
    {
        var added = Now.AddHours(-10);
        Assert.Equal("Applied", ProfileSinceAdded.Text(added, true, null, Now));
        Assert.Equal("Applied", ProfileSinceAdded.Text(added, true, added.AddHours(-1), Now));
        Assert.Equal("Applied", ProfileSinceAdded.Text(null, true, Now, Now));
    }

    [Fact]
    public void Other_rows_show_time_since_added()
    {
        Assert.Equal("5 h 20 min", ProfileSinceAdded.Text(Now.AddMinutes(-320.5), false, null, Now));
        Assert.Equal("< 1 min", ProfileSinceAdded.Text(Now.AddSeconds(-20), false, null, Now));
        Assert.Equal("< 1 min", ProfileSinceAdded.Text(Now.AddMinutes(5), false, null, Now));
        Assert.Equal("3 d", ProfileSinceAdded.Text(Now.AddDays(-3), false, null, Now));
        Assert.Equal(string.Empty, ProfileSinceAdded.Text(null, false, null, Now));
    }
}
