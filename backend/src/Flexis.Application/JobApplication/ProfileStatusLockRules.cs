namespace Flexis.Application.JobApplication;

/// <summary>
/// The profile sheet Status lock: a row's Status is editable for 24 hours after its Added time (longer while a
/// temporary Status unlock covers it). Applied by <c>ApplyWorkbookProtectionAsync</c>.
/// </summary>
public static class ProfileStatusLockRules
{
    /// <summary>How long after its Added time a profile row's Status stays editable.</summary>
    public static readonly TimeSpan EditableWindow = TimeSpan.FromHours(24);
}
