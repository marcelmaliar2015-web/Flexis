using System.Reflection;
using Flexis.Api.Access;
using Flexis.Api.Controllers;
using Flexis.Application.Common;
using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Routing;
using Xunit;

namespace Flexis.Tests;

/// <summary>Tab permissions and custom roles (ADR 066).</summary>
public sealed class TabPermissionsTests
{
    private static readonly Group Team = Group.Create("Team", "team", string.Empty);

    private const string Interviews = "JobApplication.interviews";
    private const string Financial = "JobApplication.financial";

    // ---- Format back-compat ---------------------------------------------------------------------------------------

    [Theory]
    [InlineData("")]
    [InlineData("MailCheck=View")]
    [InlineData("MailCheck=Edit; logs=hidden;Nope=Edit;Usage=Sideways;;")]
    [InlineData("JobApplication=2;Integrations=Hidden")]
    public void Area_only_strings_parse_exactly_as_before(string text)
    {
        var set = PermissionSet.Parse(text);
        Assert.Equal(GroupPermissions.ParseOverrides(text), set.Areas);
        Assert.Empty(set.Tabs);
        Assert.Equal(GroupPermissions.FormatOverrides(set.Areas), set.Format());
    }

    [Fact]
    public void Tab_entries_parse_canonicalize_and_round_trip()
    {
        var set = PermissionSet.Parse("jobapplication.FINANCIAL=hidden;MailCheck=View;JobApplication.interviews=View;JobApplication.nope=Hidden;Bogus.tab=View");
        Assert.Equal(AccessLevel.View, set.Areas[PermissionArea.MailCheck]);
        Assert.Equal(2, set.Tabs.Count);
        Assert.Equal(AccessLevel.Hidden, set.Tabs[Financial]);
        Assert.Equal(AccessLevel.View, set.Tabs[Interviews]);
        // Areas first, then tabs in catalog order (interviews comes before financial on the page).
        Assert.Equal("MailCheck=View;JobApplication.interviews=View;JobApplication.financial=Hidden", set.Format());
        Assert.Equal(set.Format(), PermissionSet.Parse(set.Format()).Format());
    }

    [Fact]
    public void Old_area_parser_ignores_tab_entries()
    {
        var areas = GroupPermissions.ParseOverrides("MailCheck=View;JobApplication.financial=Hidden");
        Assert.Single(areas);
        Assert.Equal(AccessLevel.View, areas[PermissionArea.MailCheck]);
    }

    [Fact]
    public void Existing_memberships_keep_identical_access()
    {
        foreach (var role in GroupRoles.BuiltIn)
        {
            foreach (var stored in new[] { "", "MailCheck=Edit;Logs=Hidden", "Integrations=Edit" })
            {
                var resolved = GroupPermissions.Resolve(role, null, PermissionSet.Parse(stored));
                Assert.Equal(GroupPermissions.Resolve(role, GroupPermissions.ParseOverrides(stored)), resolved.Areas);
                // No tab entries: every tab follows its area.
                foreach (var tab in PermissionTabs.All)
                {
                    Assert.Equal(resolved.Areas[tab.Area], resolved.Tabs[tab.Id]);
                }
            }
        }
    }

    [Fact]
    public void Request_validation_rejects_unknown_tabs()
    {
        Assert.Null(PermissionSet.TryCreate(null, new Dictionary<string, AccessLevel> { ["JobApplication.nope"] = AccessLevel.View }, out var error));
        Assert.Contains("not a known tab", error);
        Assert.Throws<ValidationFailedException>(() =>
            GroupRules.CleanPermissions(null, new Dictionary<string, AccessLevel> { ["Nope"] = AccessLevel.View }));
        var ok = GroupRules.CleanPermissions(null, new Dictionary<string, AccessLevel> { ["jobapplication.interviews"] = AccessLevel.View });
        Assert.Equal(AccessLevel.View, ok.Tabs[Interviews]);
    }

    // ---- Tab resolution -------------------------------------------------------------------------------------------

    [Fact]
    public void Tab_is_the_minimum_of_area_and_cap()
    {
        var overrides = PermissionSet.Parse("JobApplication.financial=Hidden;JobApplication.interviews=View");
        var user = GroupPermissions.Resolve(GroupRole.User, null, overrides);
        Assert.Equal(AccessLevel.Edit, user.Areas[PermissionArea.JobApplication]);
        Assert.Equal(AccessLevel.Hidden, user.Tabs[Financial]);
        Assert.Equal(AccessLevel.View, user.Tabs[Interviews]);
        Assert.Equal(AccessLevel.Edit, user.Tabs["JobApplication.search"]);

        // A Viewer has View on the area: a cap of Edit cannot raise a tab above it.
        var viewer = GroupPermissions.Resolve(GroupRole.Viewer, null, PermissionSet.Parse("JobApplication.search=Edit"));
        Assert.Equal(AccessLevel.View, viewer.Tabs["JobApplication.search"]);
    }

    [Fact]
    public void Hidden_area_hides_every_tab()
    {
        var resolved = GroupPermissions.Resolve(GroupRole.User, null, PermissionSet.Parse("MailCheck=Hidden;MailCheck.check=Edit"));
        Assert.All(PermissionTabs.For(PermissionArea.MailCheck), tab => Assert.Equal(AccessLevel.Hidden, resolved.Tabs[tab.Id]));
    }

    [Fact]
    public void Admins_always_have_edit_on_every_tab()
    {
        var resolved = GroupPermissions.Resolve(GroupRole.Admin, null, PermissionSet.Parse("JobApplication.financial=Hidden;Logs=Hidden"));
        Assert.All(resolved.Tabs.Values, level => Assert.Equal(AccessLevel.Edit, level));
        Assert.All(resolved.Areas.Values, level => Assert.Equal(AccessLevel.Edit, level));
    }

    // ---- Custom roles ---------------------------------------------------------------------------------------------

    private static GroupCustomRole Recruiter() => GroupCustomRole.Create(
        Team.Id,
        "Recruiter",
        "Interviews and applications",
        PermissionSet.Parse("JobApplication=Edit;MailCheck=View;JobApplication.financial=Hidden;JobApplication.search=Edit"));

    [Fact]
    public void Custom_role_stores_every_area_and_only_real_caps()
    {
        var role = Recruiter();
        var definition = role.Definition();
        Assert.Equal(GroupPermissions.Areas.Count, definition.Areas.Count);
        Assert.Equal(AccessLevel.Hidden, definition.Areas[PermissionArea.Integrations]);
        Assert.Equal(AccessLevel.Edit, definition.Areas[PermissionArea.JobApplication]);
        // A cap of Edit means "same as page" and is not stored.
        Assert.Equal([Financial], definition.Tabs.Keys);
        Assert.Equal("recruiter", role.NameKey);
    }

    [Fact]
    public void Custom_role_gives_the_defaults_and_member_overrides_apply_on_top()
    {
        var role = Recruiter();
        var membership = GroupMembership.Create(Team.Id, Guid.NewGuid(), GroupRole.Custom, role.Id);
        var plain = membership.Resolve(role.Definition());
        Assert.Equal(AccessLevel.View, plain.Areas[PermissionArea.MailCheck]);
        Assert.Equal(AccessLevel.Hidden, plain.Areas[PermissionArea.Statistics]);
        Assert.Equal(AccessLevel.Hidden, plain.Tabs[Financial]);
        Assert.Equal(AccessLevel.Edit, plain.Tabs[Interviews]);

        membership.SetOverrides(
            PermissionSet.Parse("MailCheck=Edit;Statistics=Hidden;JobApplication.financial=Edit;JobApplication.interviews=View"),
            role.Definition());
        // Statistics=Hidden equals the role's own level: dropped. financial=Edit lifts the role's cap: kept.
        Assert.Equal("MailCheck=Edit;JobApplication.interviews=View;JobApplication.financial=Edit", membership.PermissionOverrides);

        var effective = membership.Resolve(role.Definition());
        Assert.Equal(AccessLevel.Edit, effective.Areas[PermissionArea.MailCheck]);
        Assert.Equal(AccessLevel.Edit, effective.Tabs[Financial]);
        Assert.Equal(AccessLevel.View, effective.Tabs[Interviews]);
    }

    [Fact]
    public void Membership_drops_tab_overrides_that_change_nothing()
    {
        var membership = GroupMembership.Create(Team.Id, Guid.NewGuid(), GroupRole.User);
        membership.SetOverrides(PermissionSet.Parse("JobApplication.search=Edit;JobApplication.financial=View"), null);
        Assert.Equal("JobApplication.financial=View", membership.PermissionOverrides);

        // The area-only setter (ADR 061 callers) keeps tab overrides.
        membership.SetOverrides(new Dictionary<PermissionArea, AccessLevel> { [PermissionArea.Logs] = AccessLevel.Hidden });
        Assert.Equal("Logs=Hidden;JobApplication.financial=View", membership.PermissionOverrides);
    }

    [Fact]
    public void Custom_role_requires_its_id_and_built_in_roles_clear_it()
    {
        Assert.Throws<ArgumentException>(() => GroupMembership.Create(Team.Id, Guid.NewGuid(), GroupRole.Custom));
        var membership = GroupMembership.Create(Team.Id, Guid.NewGuid(), GroupRole.Custom, Guid.NewGuid());
        membership.ChangeRole(GroupRole.Viewer, Guid.NewGuid());
        Assert.Null(membership.CustomRoleId);
        Assert.Throws<ValidationFailedException>(() => GroupRules.EnsureRole(GroupRole.Custom, null));
    }

    [Theory]
    [InlineData("Recruiter", "Recruiter")]
    [InlineData("  Finance   team ", "Finance team")]
    [InlineData("QA", "QA")]
    public void Role_names_are_normalized(string input, string expected)
    {
        Assert.Equal(expected, GroupRules.NormalizeRoleName(input));
    }

    [Theory]
    [InlineData("")]
    [InlineData("A")]
    [InlineData("admin")]
    [InlineData("VIEWER")]
    [InlineData("User")]
    [InlineData("Custom")]
    [InlineData("Super Admin")]
    [InlineData("This role name is far too long to be accepted")]
    public void Invalid_role_names_are_refused(string input)
    {
        Assert.Throws<ValidationFailedException>(() => GroupRules.NormalizeRoleName(input));
    }

    [Fact]
    public void Role_description_is_limited()
    {
        Assert.Equal("Short", GroupRules.NormalizeRoleDescription(" Short "));
        Assert.Throws<ValidationFailedException>(() => GroupRules.NormalizeRoleDescription(new string('x', 201)));
    }

    // ---- Enforcement ----------------------------------------------------------------------------------------------

    private static GroupAccess Access(GroupRole role, string overrides, PermissionSet? customRole = null)
    {
        var effective = GroupPermissions.Resolve(role, customRole, PermissionSet.Parse(overrides));
        return new GroupAccess(Guid.NewGuid(), false, Team, role, effective.Areas, null, effective.Tabs);
    }

    [Fact]
    public void Filter_enforces_the_tab_level()
    {
        var rule = new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "interviews" };
        var viewOnly = Access(GroupRole.User, "JobApplication.interviews=View");
        Assert.Null(AccessFilter.Check(rule, viewOnly, "GET"));
        Assert.Equal("You have view-only access to Job Application › Interviews.", AccessFilter.Check(rule, viewOnly, "POST"));

        var hidden = Access(GroupRole.User, "JobApplication.interviews=Hidden");
        Assert.Equal("You don't have access to Job Application › Interviews.", AccessFilter.Check(rule, hidden, "GET"));
        // Other tabs and area-level endpoints are untouched.
        Assert.Null(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.JobApplication), hidden, "POST"));
        Assert.Null(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "search" }, hidden, "POST"));
    }

    [Fact]
    public void Filter_tab_rule_respects_level_and_read_from()
    {
        var hidden = Access(GroupRole.User, "JobApplication.search=Hidden");
        var search = new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "search", Level = AccessLevel.View };
        Assert.NotNull(AccessFilter.Check(search, hidden, "POST"));
        Assert.Null(AccessFilter.Check(search, Access(GroupRole.Viewer, string.Empty), "POST"));

        var shared = new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "search", ReadFrom = [PermissionArea.Statistics] };
        Assert.Null(AccessFilter.Check(shared, hidden, "GET"));
        Assert.NotNull(AccessFilter.Check(shared, hidden, "PUT"));
    }

    [Fact]
    public void Access_without_tab_data_follows_the_area()
    {
        var superAdmin = new GroupAccess(Guid.NewGuid(), true, Team, null, GroupPermissions.All(AccessLevel.Edit), null);
        Assert.Equal(AccessLevel.Edit, superAdmin.TabLevel(PermissionArea.JobApplication, "financial"));
        Assert.Null(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "financial" }, superAdmin, "POST"));
    }

    [Fact]
    public void Custom_role_member_is_enforced()
    {
        var role = Recruiter();
        var member = Access(GroupRole.Custom, string.Empty, role.Definition());
        Assert.False(member.IsGroupAdmin);
        Assert.NotNull(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "financial" }, member, "GET"));
        Assert.Null(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.JobApplication) { Tab = "interviews" }, member, "POST"));
        Assert.NotNull(AccessFilter.Check(new PermissionAreaAttribute(PermissionArea.MailCheck), member, "POST"));
        Assert.NotNull(AccessFilter.Check(new GroupAdminAttribute(), member, "GET"));
    }

    [Fact]
    public void Every_tab_rule_names_a_catalog_tab()
    {
        var actions = Actions();
        Assert.Empty(AccessCoverage.FindUnknownTabs(actions));
        var tabbed = actions.Where(action => AccessFilter.RuleFor(action) is PermissionAreaAttribute { Tab: not null }).ToList();
        Assert.True(tabbed.Count >= 20, $"Only {tabbed.Count} tab-gated actions found.");

        var bogus = new ControllerActionDescriptor
        {
            ControllerTypeInfo = typeof(BogusController).GetTypeInfo(),
            MethodInfo = typeof(BogusController).GetMethod(nameof(BogusController.Get))!,
            ControllerName = "Bogus",
            ActionName = "Get"
        };
        Assert.Single(AccessCoverage.FindUnknownTabs([bogus]));
    }

    [Fact]
    public void Role_management_is_blocked_while_impersonating()
    {
        foreach (var name in new[] { "CreateRole", "UpdateRole", "DeleteRole" })
        {
            Assert.NotNull(typeof(GroupController).GetMethod(name)!.GetCustomAttribute<NotWhileImpersonatingAttribute>());
        }
    }

    [Fact]
    public void Catalog_ids_are_unique_and_every_area_but_integrations_has_tabs()
    {
        Assert.Equal(PermissionTabs.All.Count, PermissionTabs.All.Select(tab => tab.Id).Distinct(StringComparer.OrdinalIgnoreCase).Count());
        foreach (var area in GroupPermissions.Areas.Where(area => area != PermissionArea.Integrations))
        {
            Assert.NotEmpty(PermissionTabs.For(area));
        }

        var catalog = GroupRolesService.Catalog();
        Assert.Equal(GroupPermissions.Areas.Count, catalog.Areas.Count);
    }

    private static List<ControllerActionDescriptor> Actions() =>
        typeof(FlexisControllerBase).Assembly.GetTypes()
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

    private sealed class BogusController : ControllerBase
    {
        [PermissionArea(PermissionArea.JobApplication, Tab = "Interviews")]
        [HttpGet]
        public IActionResult Get() => Ok();
    }
}
