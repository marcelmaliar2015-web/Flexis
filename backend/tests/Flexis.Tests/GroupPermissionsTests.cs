using Flexis.Domain.Groups;
using Xunit;

namespace Flexis.Tests;

public sealed class GroupPermissionsTests
{
    [Theory]
    [InlineData(GroupRole.Admin, PermissionArea.Integrations, AccessLevel.Edit)]
    [InlineData(GroupRole.Admin, PermissionArea.MailCheck, AccessLevel.Edit)]
    [InlineData(GroupRole.User, PermissionArea.MailCheck, AccessLevel.Edit)]
    [InlineData(GroupRole.User, PermissionArea.Integrations, AccessLevel.View)]
    [InlineData(GroupRole.Viewer, PermissionArea.JobApplication, AccessLevel.View)]
    [InlineData(GroupRole.Viewer, PermissionArea.Logs, AccessLevel.View)]
    [InlineData(GroupRole.Viewer, PermissionArea.Integrations, AccessLevel.Hidden)]
    public void Role_defaults(GroupRole role, PermissionArea area, AccessLevel expected)
    {
        Assert.Equal(expected, GroupPermissions.Default(role, area));
        Assert.Equal(expected, GroupPermissions.Resolve(role, new Dictionary<PermissionArea, AccessLevel>())[area]);
    }

    [Fact]
    public void Overrides_apply_to_users_and_viewers()
    {
        var overrides = new Dictionary<PermissionArea, AccessLevel>
        {
            [PermissionArea.MailCheck] = AccessLevel.Edit,
            [PermissionArea.Logs] = AccessLevel.Hidden
        };

        var viewer = GroupPermissions.Resolve(GroupRole.Viewer, overrides);
        Assert.Equal(AccessLevel.Edit, viewer[PermissionArea.MailCheck]);
        Assert.Equal(AccessLevel.Hidden, viewer[PermissionArea.Logs]);
        Assert.Equal(AccessLevel.View, viewer[PermissionArea.Usage]);
        Assert.Equal(GroupPermissions.Areas.Count, viewer.Count);
    }

    [Fact]
    public void Admins_ignore_overrides()
    {
        var overrides = new Dictionary<PermissionArea, AccessLevel> { [PermissionArea.Integrations] = AccessLevel.Hidden };
        Assert.Equal(AccessLevel.Edit, GroupPermissions.Resolve(GroupRole.Admin, overrides)[PermissionArea.Integrations]);
    }

    [Fact]
    public void Overrides_round_trip_and_ignore_garbage()
    {
        var parsed = GroupPermissions.ParseOverrides("MailCheck=Edit; logs=hidden;Nope=Edit;Usage=Sideways;;");
        Assert.Equal(2, parsed.Count);
        Assert.Equal(AccessLevel.Edit, parsed[PermissionArea.MailCheck]);
        Assert.Equal(AccessLevel.Hidden, parsed[PermissionArea.Logs]);
        Assert.Equal("MailCheck=Edit;Logs=Hidden", GroupPermissions.FormatOverrides(parsed));
        Assert.Empty(GroupPermissions.ParseOverrides(null));
    }

    [Fact]
    public void Membership_keeps_only_real_overrides()
    {
        var membership = GroupMembership.Create(Guid.NewGuid(), Guid.NewGuid(), GroupRole.Viewer);
        membership.SetOverrides(new Dictionary<PermissionArea, AccessLevel>
        {
            [PermissionArea.MailCheck] = AccessLevel.View, // same as the default: dropped
            [PermissionArea.Automation] = AccessLevel.Edit
        });

        Assert.Equal("Automation=Edit", membership.PermissionOverrides);
        Assert.Equal(AccessLevel.Edit, membership.Effective()[PermissionArea.Automation]);

        membership.ChangeRole(GroupRole.User);
        Assert.Equal(AccessLevel.Edit, membership.Effective()[PermissionArea.MailCheck]);
    }
}
