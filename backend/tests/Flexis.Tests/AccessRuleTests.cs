using System.Reflection;
using Flexis.Api.Access;
using Flexis.Api.Controllers;
using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Routing;
using Xunit;

namespace Flexis.Tests;

public sealed class AccessRuleTests
{
    private static readonly Group Team = Group.Create("Team", "team", string.Empty);

    private static GroupAccess Member(GroupRole role, Dictionary<PermissionArea, AccessLevel>? overrides = null) =>
        new(Guid.NewGuid(), false, Team, role, GroupPermissions.Resolve(role, overrides ?? []), null);

    [Fact]
    public void Viewer_reads_but_cannot_write()
    {
        var rule = new PermissionAreaAttribute(PermissionArea.MailCheck);
        var viewer = Member(GroupRole.Viewer);
        Assert.Null(AccessFilter.Check(rule, viewer, "GET"));
        Assert.Null(AccessFilter.Check(rule, viewer, "HEAD"));
        Assert.Equal("You have view-only access to Mail Check.", AccessFilter.Check(rule, viewer, "POST"));
        Assert.Equal("You have view-only access to Mail Check.", AccessFilter.Check(rule, viewer, "DELETE"));
    }

    [Fact]
    public void Hidden_area_is_refused_for_reads_too()
    {
        var rule = new PermissionAreaAttribute(PermissionArea.Integrations);
        Assert.Equal("You don't have access to Integrations.", AccessFilter.Check(rule, Member(GroupRole.Viewer), "GET"));
    }

    [Fact]
    public void ReadFrom_allows_reads_only()
    {
        var rule = new PermissionAreaAttribute(PermissionArea.Integrations) { ReadFrom = [PermissionArea.MailCheck] };
        var viewer = Member(GroupRole.Viewer);
        Assert.Null(AccessFilter.Check(rule, viewer, "GET"));
        Assert.NotNull(AccessFilter.Check(rule, viewer, "PUT"));
    }

    [Fact]
    public void Explicit_level_treats_a_post_as_a_read()
    {
        var rule = new PermissionAreaAttribute(PermissionArea.JobApplication) { Level = AccessLevel.View };
        Assert.Null(AccessFilter.Check(rule, Member(GroupRole.Viewer), "POST"));
    }

    [Fact]
    public void Overrides_are_enforced()
    {
        var viewer = Member(GroupRole.Viewer, new() { [PermissionArea.MailCheck] = AccessLevel.Edit, [PermissionArea.Logs] = AccessLevel.Hidden });
        Assert.Null(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.MailCheck), viewer, "POST"));
        Assert.NotNull(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.Logs), viewer, "GET"));
    }

    [Fact]
    public void Admin_rules()
    {
        Assert.Null(AccessFilter.Check(new GroupAdminAttribute(), Member(GroupRole.Admin), "POST"));
        Assert.NotNull(AccessFilter.Check(new GroupAdminAttribute(), Member(GroupRole.User), "GET"));
        Assert.NotNull(AccessFilter.Check(new SuperAdminAttribute(), Member(GroupRole.Admin), "GET"));
        var superAdmin = new GroupAccess(Guid.NewGuid(), true, Team, null, GroupPermissions.All(AccessLevel.Edit), null);
        Assert.Null(AccessFilter.Check(new SuperAdminAttribute(), superAdmin, "GET"));
        Assert.Null(AccessFilter.Check(new GroupAdminAttribute(), superAdmin, "DELETE"));
    }

    [Fact]
    public void No_group_means_no_group_data()
    {
        var lonely = new GroupAccess(Guid.NewGuid(), false, null, null, GroupPermissions.All(AccessLevel.Hidden), null);
        Assert.NotNull(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.Usage), lonely, "GET"));
        Assert.NotNull(AccessFilter.Check(new GroupScopedAttribute(), lonely, "GET"));
        Assert.Null(AccessFilter.Check(new UserScopedAttribute(), lonely, "GET"));
    }

    /// <summary>The same rule AccessCoverage enforces at startup, checked without starting the API.</summary>
    [Fact]
    public void Every_controller_action_has_an_access_rule()
    {
        var actions = typeof(FlexisControllerBase).Assembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type) && !type.IsAbstract)
            .SelectMany(type => type.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                .Where(method => method.GetCustomAttributes<HttpMethodAttribute>().Any())
                .Select(method => new ControllerActionDescriptor
                {
                    ControllerTypeInfo = type.GetTypeInfo(),
                    MethodInfo = method,
                    ControllerName = type.Name,
                    ActionName = method.Name
                }))
            .ToList();

        Assert.True(actions.Count > 100, $"Only {actions.Count} actions found.");
        var uncovered = actions
            .Where(action => !AccessFilter.IsAnonymous(action) && !AccessFilter.IsDeviceOnly(action) && AccessFilter.RuleFor(action) is null)
            .Select(action => $"{action.ControllerName}.{action.ActionName}")
            .ToList();
        Assert.Empty(uncovered);
    }

    [Fact]
    public void Super_admin_and_member_management_are_blocked_while_impersonating()
    {
        Assert.NotNull(typeof(AdminController).GetCustomAttribute<NotWhileImpersonatingAttribute>());
        foreach (var name in new[] { "AddMember", "CreateMember", "UpdateMember", "RemoveMember", "RevokeMemberDevice" })
        {
            Assert.NotNull(typeof(GroupController).GetMethod(name)!.GetCustomAttribute<NotWhileImpersonatingAttribute>());
        }
    }
}
