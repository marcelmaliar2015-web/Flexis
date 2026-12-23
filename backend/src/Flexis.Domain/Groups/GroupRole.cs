namespace Flexis.Domain.Groups;

/// <summary>A member's role inside one group (ADR 061). Super Admin is a user flag, not a group role.</summary>
public enum GroupRole
{
    Admin = 1,
    User = 2,
    Viewer = 3,

    /// <summary>A group's own named role (ADR 066); the membership's <c>CustomRoleId</c> says which.</summary>
    Custom = 4
}

public static class GroupRoles
{
    /// <summary>The roles every group has; they cannot be changed or deleted.</summary>
    public static IReadOnlyList<GroupRole> BuiltIn { get; } = [GroupRole.Admin, GroupRole.User, GroupRole.Viewer];

    public static bool IsBuiltIn(GroupRole role) => role is GroupRole.Admin or GroupRole.User or GroupRole.Viewer;

    public static string Description(GroupRole role) => role switch
    {
        GroupRole.Admin => "Full access everywhere, manages members and roles. Overrides never apply.",
        GroupRole.User => "Works everywhere; can see but not change integrations.",
        GroupRole.Viewer => "Can look at everything except integrations; cannot change anything.",
        _ => string.Empty
    };
}
