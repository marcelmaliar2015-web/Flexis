using Flexis.Domain.Groups;

namespace Flexis.Api.Access;

/// <summary>
/// Access rules for controllers and actions (ADR 061). Every action needs exactly one: an action-level rule replaces
/// the controller-level one. <see cref="AccessCoverage"/> fails startup when an action has none.
/// </summary>
public interface IAccessRule
{
}

/// <summary>
/// Group data in one area. GET/HEAD need View, any other method needs Edit (or <see cref="Level"/> when set, e.g. a
/// search sent as POST). <see cref="ReadFrom"/> lists other areas whose View also allows reading (a page in another
/// area shows this data). <see cref="Tab"/> narrows the rule to one tab of the area's page (ADR 066): the caller's
/// level is then the tab's effective level, which is never more than the area's.
/// </summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class PermissionAreaAttribute : Attribute, IAccessRule
{
    public PermissionAreaAttribute(PermissionArea area)
    {
        Area = area;
    }

    public PermissionArea Area { get; }

    public PermissionArea[] ReadFrom { get; init; } = [];

    /// <summary>Overrides the level the HTTP method implies.</summary>
    public AccessLevel Level { get; init; } = AccessLevel.Hidden;

    /// <summary>
    /// Key of the area's tab this endpoint belongs to (the page's <c>?tab=</c> value, see
    /// <see cref="PermissionTabs"/>). Only for endpoints that serve that one tab; shared data stays area-level.
    /// Unknown keys stop the API from starting (<see cref="AccessCoverage"/>).
    /// </summary>
    public string? Tab { get; init; }
}

/// <summary>Needs an active group but no particular area (each part filters by permission itself).</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class GroupScopedAttribute : Attribute, IAccessRule
{
}

/// <summary>About the signed-in person only (account, own devices, diagnostics): no group needed.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class UserScopedAttribute : Attribute, IAccessRule
{
}

/// <summary>Admin of the active group (or a Super Admin).</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class GroupAdminAttribute : Attribute, IAccessRule
{
}

/// <summary>Super Admin only.</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class SuperAdminAttribute : Attribute, IAccessRule
{
}

/// <summary>Refused while a Super Admin is viewing the app as someone else (ADR 061).</summary>
[AttributeUsage(AttributeTargets.Class | AttributeTargets.Method, AllowMultiple = false)]
public sealed class NotWhileImpersonatingAttribute : Attribute
{
}
