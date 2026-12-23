namespace Flexis.Domain.Groups;

/// <summary>
/// A user's membership of one group: their role there (built-in, or a custom role of the group, ADR 066) and any
/// per-member permission overrides (areas and tabs).
/// </summary>
public sealed class GroupMembership
{
    private GroupMembership()
    {
        PermissionOverrides = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid GroupId { get; private set; }

    public Guid UserId { get; private set; }

    public GroupRole Role { get; private set; }

    /// <summary>Set exactly when <see cref="Role"/> is <see cref="GroupRole.Custom"/>.</summary>
    public Guid? CustomRoleId { get; private set; }

    /// <summary>Overrides of the role's levels, see <see cref="PermissionSet"/>.</summary>
    public string PermissionOverrides { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static GroupMembership Create(Guid groupId, Guid userId, GroupRole role, Guid? customRoleId = null)
    {
        var membership = new GroupMembership
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            UserId = userId,
            PermissionOverrides = string.Empty,
            CreatedAt = DateTimeOffset.UtcNow
        };
        membership.ChangeRole(role, customRoleId);
        return membership;
    }

    public void ChangeRole(GroupRole role, Guid? customRoleId = null)
    {
        if (role == GroupRole.Custom && customRoleId is null)
        {
            throw new ArgumentException("A custom role needs its id.", nameof(customRoleId));
        }

        Role = role;
        CustomRoleId = role == GroupRole.Custom ? customRoleId : null;
    }

    /// <summary>The area part of the overrides (ADR 061 shape).</summary>
    public IReadOnlyDictionary<PermissionArea, AccessLevel> Overrides() =>
        GroupPermissions.ParseOverrides(PermissionOverrides);

    /// <summary>Area and tab overrides.</summary>
    public PermissionSet OverrideSet() => PermissionSet.Parse(PermissionOverrides);

    /// <summary>Area-only overrides for a built-in role (keeps any tab overrides).</summary>
    public void SetOverrides(IReadOnlyDictionary<PermissionArea, AccessLevel> overrides)
    {
        SetOverrides(new PermissionSet(overrides, OverrideSet().Tabs), null);
    }

    /// <summary>Keeps only real overrides, so a later role change still applies.</summary>
    /// <param name="customRole">The custom role's definition when <see cref="Role"/> is Custom.</param>
    public void SetOverrides(PermissionSet overrides, PermissionSet? customRole)
    {
        PermissionOverrides = GroupPermissions.Normalize(overrides, Role, customRole).Format();
    }

    /// <summary>Effective area levels for a built-in role (ADR 061 shape).</summary>
    public IReadOnlyDictionary<PermissionArea, AccessLevel> Effective() => Resolve(null).Areas;

    /// <param name="customRole">The custom role's definition when <see cref="Role"/> is Custom.</param>
    public EffectivePermissions Resolve(PermissionSet? customRole) =>
        GroupPermissions.Resolve(Role, customRole, OverrideSet());
}
