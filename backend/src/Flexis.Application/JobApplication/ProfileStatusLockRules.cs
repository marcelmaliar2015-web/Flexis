using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

/// <summary>
/// When a profile row's Status cell locks: 24 hours after its Added time, or later while a temporary Status unlock
/// (Automation → Status unlock) covers the row. The sheet lock (<c>ApplyWorkbookProtectionAsync</c>) and the
/// "Time to lock" column both use this rule.
/// </summary>
public static class ProfileStatusLockRules
{
    /// <summary>How long after its Added time a profile row's Status stays editable.</summary>
    public static readonly TimeSpan EditableWindow = TimeSpan.FromHours(24);

    /// <summary>Text written for rows whose Status is already locked.</summary>
    public const string LockedText = "Locked";

    /// <summary>
    /// When the row's Status locks, or null when it is locked already and no unlock covers it (for example a row
    /// with no Added time). The result can be in the past.
    /// </summary>
    public static DateTimeOffset? LocksAt(
        DateTimeOffset? added,
        JobListingRow listing,
        IReadOnlyList<StatusUnlockRule> unlocks,
        DateTimeOffset now)
    {
        DateTimeOffset? locksAt = added is { } at ? at + EditableWindow : null;
        string? key = null;
        foreach (var rule in unlocks.Where(rule => rule.ExpiresAt > now))
        {
            var covers = rule.Scope switch
            {
                ProfileStatusUnlockScope.AllRows => true,
                ProfileStatusUnlockScope.AddedBetween => added is { } value
                    && (rule.AddedFrom is null || value >= rule.AddedFrom)
                    && (rule.AddedTo is null || value <= rule.AddedTo),
                ProfileStatusUnlockScope.Rows => rule.RowKeys.Contains(key ??= StatusUnlockKeys.For(listing)),
                _ => false
            };
            if (covers && (locksAt is null || rule.ExpiresAt > locksAt))
            {
                locksAt = rule.ExpiresAt;
            }
        }

        return locksAt;
    }

    /// <summary>"23 h 10 min", "45 min", "< 1 min" while editable; "Locked" once the time has passed.</summary>
    public static string TimeToLock(DateTimeOffset? locksAt, DateTimeOffset now)
    {
        if (locksAt is not { } at || at <= now)
        {
            return LockedText;
        }

        // Round down, so the column never promises more time than is left.
        var minutes = (long)Math.Floor((at - now).TotalMinutes);
        if (minutes < 1)
        {
            return "< 1 min";
        }

        if (minutes < 60)
        {
            return $"{minutes} min";
        }

        if (minutes < 24 * 60)
        {
            var rest = minutes % 60;
            return rest > 0 ? $"{minutes / 60} h {rest} min" : $"{minutes / 60} h";
        }

        var hours = minutes % (24 * 60) / 60;
        return hours > 0 ? $"{minutes / (24 * 60)} d {hours} h" : $"{minutes / (24 * 60)} d";
    }
}
