namespace Flexis.Domain.Groups;

/// <summary>Areas of the app a member can be given Hidden / View / Edit access to (ADR 061).</summary>
public enum PermissionArea
{
    JobApplication = 1,
    MailCheck = 2,
    Statistics = 3,
    Automation = 4,
    Usage = 5,
    Logs = 6,

    /// <summary>Google / Microsoft / AI key / jobright connections, OAuth clients and group settings.</summary>
    Integrations = 7
}

public enum AccessLevel
{
    Hidden = 0,
    View = 1,
    Edit = 2
}
