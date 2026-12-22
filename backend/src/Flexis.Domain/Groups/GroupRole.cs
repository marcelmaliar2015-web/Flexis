namespace Flexis.Domain.Groups;

/// <summary>A member's role inside one group (ADR 061). Super Admin is a user flag, not a group role.</summary>
public enum GroupRole
{
    Admin = 1,
    User = 2,
    Viewer = 3
}
