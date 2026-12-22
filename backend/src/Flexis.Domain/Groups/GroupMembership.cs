namespace Flexis.Domain.Groups;

/// <summary>A user's membership of one group: their role there and any per-area permission overrides.</summary>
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

    /// <summary>Overrides of the role defaults, see <see cref="GroupPermissions.ParseOverrides"/>.</summary>
    public string PermissionOverrides { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static GroupMembership Create(Guid groupId, Guid userId, GroupRole role)
    {
        return new GroupMembership
        {
            Id = Guid.NewGuid(),
            GroupId = groupId,
            UserId = userId,
            Role = role,
            PermissionOverrides = string.Empty,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    public void ChangeRole(GroupRole role)
    {
        Role = role;
    }

    public IReadOnlyDictionary<PermissionArea, AccessLevel> Overrides() =>
        GroupPermissions.ParseOverrides(PermissionOverrides);

    public void SetOverrides(IReadOnlyDictionary<PermissionArea, AccessLevel> overrides)
    {
        // Keep only real overrides: a value equal to the role default is dropped, so a later role change still applies.
        var real = overrides
            .Where(pair => Enum.IsDefined(pair.Key) && Enum.IsDefined(pair.Value)
                && GroupPermissions.Default(Role, pair.Key) != pair.Value)
            .ToDictionary(pair => pair.Key, pair => pair.Value);
        PermissionOverrides = GroupPermissions.FormatOverrides(real);
    }

    public IReadOnlyDictionary<PermissionArea, AccessLevel> Effective() =>
        GroupPermissions.Resolve(Role, Overrides());
}
