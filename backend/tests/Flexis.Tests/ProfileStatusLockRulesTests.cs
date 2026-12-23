using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Xunit;

namespace Flexis.Tests;

public sealed class ProfileStatusLockRulesTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);
    private static readonly JobListingRow Job = new("Acme", "Engineer", "https://example.com/1", "jd");

    private static StatusUnlockRule Unlock(
        ProfileStatusUnlockScope scope,
        DateTimeOffset expires,
        IReadOnlySet<string>? keys = null,
        DateTimeOffset? from = null,
        DateTimeOffset? to = null) =>
        new(scope, keys ?? new HashSet<string>(), from, to, expires);

    [Fact]
    public void Locks_24_hours_after_added()
    {
        var locksAt = ProfileStatusLockRules.LocksAt(Now.AddHours(-1), Job, [], Now);
        Assert.Equal(Now.AddHours(23), locksAt);
        Assert.Equal("23 h", ProfileStatusLockRules.TimeToLock(locksAt, Now));
    }

    [Fact]
    public void Rounds_down_and_shows_minutes()
    {
        var locksAt = Now.AddMinutes(130.9);
        Assert.Equal("2 h 10 min", ProfileStatusLockRules.TimeToLock(locksAt, Now));
        Assert.Equal("45 min", ProfileStatusLockRules.TimeToLock(Now.AddMinutes(45.5), Now));
        Assert.Equal("< 1 min", ProfileStatusLockRules.TimeToLock(Now.AddSeconds(30), Now));
    }

    [Fact]
    public void Past_window_or_no_added_time_is_locked()
    {
        Assert.Equal("Locked", ProfileStatusLockRules.TimeToLock(
            ProfileStatusLockRules.LocksAt(Now.AddHours(-30), Job, [], Now), Now));
        Assert.Null(ProfileStatusLockRules.LocksAt(null, Job, [], Now));
        Assert.Equal("Locked", ProfileStatusLockRules.TimeToLock(null, Now));
    }

    [Fact]
    public void Unlocks_extend_the_time_for_rows_they_cover()
    {
        var added = Now.AddDays(-3);
        var key = StatusUnlockKeys.For(Job);
        Assert.Equal(Now.AddHours(5), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.AllRows, Now.AddHours(5))], Now));
        Assert.Equal(Now.AddHours(6), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.Rows, Now.AddHours(6), new HashSet<string> { key })], Now));
        Assert.Equal(Now.AddDays(2), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.AddedBetween, Now.AddDays(2), from: added.AddHours(-1), to: added.AddHours(1))], Now));
        Assert.Equal("2 d", ProfileStatusLockRules.TimeToLock(Now.AddDays(2), Now));
    }

    [Fact]
    public void Unlocks_that_do_not_cover_the_row_or_ended_change_nothing()
    {
        var added = Now.AddHours(-2);
        var other = new HashSet<string> { "someone else" };
        Assert.Equal(Now.AddHours(22), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.Rows, Now.AddDays(5), other)], Now));
        Assert.Equal(Now.AddHours(22), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.AddedBetween, Now.AddDays(5), from: Now.AddDays(-9), to: Now.AddDays(-8))], Now));
        Assert.Equal(Now.AddHours(22), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.AllRows, Now.AddHours(1))], Now));
        Assert.Equal(Now.AddHours(22), ProfileStatusLockRules.LocksAt(
            added, Job, [Unlock(ProfileStatusUnlockScope.AllRows, Now.AddMinutes(-1))], Now));
    }
}
