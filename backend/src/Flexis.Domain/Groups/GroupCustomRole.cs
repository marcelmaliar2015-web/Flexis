namespace Flexis.Domain.Groups;

/// <summary>
/// A named role a group's Admins defined (ADR 066), e.g. "Recruiter" or "Finance". Its members are never Admins:
/// their access starts from <see cref="Permissions"/> and per-member overrides still apply on top.
/// </summary>
public sealed class GroupCustomRole
{
    public const int NameMinLength = 2;
    public const int NameMaxLength = 40;
    public const int DescriptionMaxLength = 200;

    private GroupCustomRole()
    {
        Name = string.Empty;
        NameKey = string.Empty;
        Description = string.Empty;
        Permissions = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid GroupId { get; private set; }

    public string Name { get; private set; }

    /// <summary>Lower-case name; unique per group, so names are unique ignoring case.</summary>
    public string NameKey { get; private set; }

    public string Description { get; private set; }

    /// <summary>Every area's level plus tab caps, in the <see cref="PermissionSet"/> format.</summary>
    public string Permissions { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static GroupCustomRole Create(Guid groupId, string name, string description, PermissionSet permissions)
    {
        var now = DateTimeOffset.UtcNow;
        var role = new GroupCustomRole { Id = Guid.NewGuid(), GroupId = groupId, CreatedAt = now };
        role.Update(name, description, permissions);
        role.UpdatedAt = now;
        return role;
    }

    public void Update(string name, string description, PermissionSet permissions)
    {
        Name = name;
        NameKey = KeyOf(name);
        Description = description;
        // Store every area explicitly so the definition does not depend on defaults that may change later; tab caps
        // of Edit mean "same as page" and are left out.
        Permissions = GroupPermissions.Base(GroupRole.Custom, permissions).Format();
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public PermissionSet Definition() => PermissionSet.Parse(Permissions);

    public static string KeyOf(string name) => name.Trim().ToLowerInvariant();
}
