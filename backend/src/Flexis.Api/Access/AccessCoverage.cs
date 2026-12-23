using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Infrastructure;

namespace Flexis.Api.Access;

/// <summary>
/// Startup check (ADR 061): every controller action must be anonymous, Device-scheme only, or carry an access rule
/// (<see cref="IAccessRule"/>). A new endpoint without one stops the API from starting, so it can never be open to
/// every signed-in user by accident.
/// </summary>
public static class AccessCoverage
{
    public static IReadOnlyList<string> FindUncovered(IActionDescriptorCollectionProvider provider) =>
        provider.ActionDescriptors.Items
            .OfType<ControllerActionDescriptor>()
            .Where(action => !AccessFilter.IsAnonymous(action)
                && !AccessFilter.IsDeviceOnly(action)
                && AccessFilter.RuleFor(action) is null)
            .Select(action => $"{action.ControllerName}.{action.ActionName}")
            .Order(StringComparer.Ordinal)
            .ToList();

    /// <summary>Tab rules naming a tab that is not in the catalog (ADR 066); such a rule would never match.</summary>
    public static IReadOnlyList<string> FindUnknownTabs(IEnumerable<ControllerActionDescriptor> actions) =>
        actions
            .Select(action => (action, rule: AccessFilter.RuleFor(action) as PermissionAreaAttribute))
            .Where(item => item.rule?.Tab is { } tab && PermissionTabs.Find(item.rule.Area, tab)?.Key != tab)
            .Select(item => $"{item.action.ControllerName}.{item.action.ActionName} ({item.rule!.Area}.{item.rule.Tab})")
            .Distinct()
            .Order(StringComparer.Ordinal)
            .ToList();

    public static void Verify(IServiceProvider services)
    {
        var provider = services.GetRequiredService<IActionDescriptorCollectionProvider>();
        var unknownTabs = FindUnknownTabs(provider.ActionDescriptors.Items.OfType<ControllerActionDescriptor>());
        if (unknownTabs.Count > 0)
        {
            throw new InvalidOperationException(
                "These API actions name a tab that is not in the permission catalog: " + string.Join(", ", unknownTabs));
        }

        var uncovered = FindUncovered(provider);
        if (uncovered.Count > 0)
        {
            throw new InvalidOperationException(
                "These API actions have no access rule (PermissionArea, GroupScoped, UserScoped, GroupAdmin or SuperAdmin): "
                + string.Join(", ", uncovered));
        }
    }
}
