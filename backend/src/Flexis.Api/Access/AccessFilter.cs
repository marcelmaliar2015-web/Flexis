using System.Reflection;
using System.Security.Claims;
using Flexis.Application.Common;
using Flexis.Application.Groups;
using Flexis.Domain.Groups;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Mvc.Filters;

namespace Flexis.Api.Access;

/// <summary>
/// Resolves the caller's group and permissions for every JWT request and enforces the action's access rule
/// (ADR 061). Runs after authentication; anonymous and Device-scheme endpoints are left alone.
/// </summary>
public sealed class AccessFilter : IAsyncAuthorizationFilter
{
    public const string GroupHeader = "X-Flexis-Group";
    public const string ImpersonatorClaim = "imp";
    public const string ImpersonationSessionClaim = "imp_sid";

    public async Task OnAuthorizationAsync(AuthorizationFilterContext context)
    {
        if (context.ActionDescriptor is not ControllerActionDescriptor action
            || IsAnonymous(action)
            || context.HttpContext.User.Identity is not { IsAuthenticated: true } identity
            || identity.AuthenticationType == DeviceAuthenticationHandler.SchemeName)
        {
            return;
        }

        var rule = RuleFor(action);
        if (rule is null)
        {
            context.Result = Problem(StatusCodes.Status403Forbidden, "This endpoint has no access rule.");
            return;
        }

        var http = context.HttpContext;
        var user = http.User;
        if (!Guid.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var userId))
        {
            context.Result = Problem(StatusCodes.Status401Unauthorized, "Session is no longer valid.");
            return;
        }

        Guid? sessionId = Guid.TryParse(user.FindFirstValue(ImpersonationSessionClaim), out var sid) ? sid : null;
        Guid? requested = Guid.TryParse(http.Request.Headers[GroupHeader].ToString(), out var gid) ? gid : null;

        GroupAccess access;
        try
        {
            var strict = rule is not UserScopedAttribute && rule is not SuperAdminAttribute;
            access = await http.RequestServices.GetRequiredService<GroupAccessResolver>()
                .ResolveAsync(userId, requested, sessionId, strict, http.RequestAborted);
        }
        catch (AuthenticationFailedException exception)
        {
            context.Result = Problem(StatusCodes.Status401Unauthorized, exception.Message);
            return;
        }
        catch (ForbiddenException exception)
        {
            context.Result = Problem(StatusCodes.Status403Forbidden, exception.Message);
            return;
        }

        http.Items[typeof(GroupAccess)] = access;

        if (access.IsImpersonating && Has<NotWhileImpersonatingAttribute>(action))
        {
            context.Result = Problem(StatusCodes.Status403Forbidden, "Not available while viewing as another user. Exit impersonation first.");
            return;
        }

        var denial = Check(rule, access, http.Request.Method);
        if (denial is not null)
        {
            context.Result = Problem(StatusCodes.Status403Forbidden, denial);
        }
    }

    /// <summary>Null when allowed, else the message for the 403.</summary>
    public static string? Check(IAccessRule rule, GroupAccess access, string method)
    {
        switch (rule)
        {
            case UserScopedAttribute:
                return null;
            case SuperAdminAttribute:
                return access.IsSuperAdmin ? null : "Only a Super Admin can do this.";
            case GroupScopedAttribute:
                return access.Group is null ? NoGroup : null;
            case GroupAdminAttribute:
                if (access.Group is null)
                {
                    return NoGroup;
                }

                return access.IsGroupAdmin ? null : $"Only an Admin of {access.Group.Name} can do this.";
            case PermissionAreaAttribute area:
                if (access.Group is null)
                {
                    return NoGroup;
                }

                var reading = HttpMethods.IsGet(method) || HttpMethods.IsHead(method);
                var needed = area.Level != AccessLevel.Hidden ? area.Level : reading ? AccessLevel.View : AccessLevel.Edit;
                var level = area.Tab is null ? access.Level(area.Area) : access.TabLevel(area.Area, area.Tab);
                if (needed == AccessLevel.View && level < AccessLevel.View)
                {
                    level = area.ReadFrom.Select(access.Level).DefaultIfEmpty(AccessLevel.Hidden).Max();
                }

                if (level >= needed)
                {
                    return null;
                }

                var name = PermissionAreaNames.Display(area.Area, area.Tab);
                return level == AccessLevel.View
                    ? $"You have view-only access to {name}."
                    : $"You don't have access to {name}.";
            default:
                return "This endpoint has no access rule.";
        }
    }

    private const string NoGroup = "You are not a member of any group yet. Ask an admin to add you to one.";

    /// <summary>The action's own rule, else the controller's.</summary>
    public static IAccessRule? RuleFor(ControllerActionDescriptor action) =>
        action.MethodInfo.GetCustomAttributes(inherit: true).OfType<IAccessRule>().FirstOrDefault()
        ?? action.ControllerTypeInfo.GetCustomAttributes(inherit: true).OfType<IAccessRule>().FirstOrDefault();

    public static bool IsAnonymous(ControllerActionDescriptor action) =>
        action.MethodInfo.GetCustomAttribute<AllowAnonymousAttribute>() is not null
        || action.ControllerTypeInfo.GetCustomAttribute<AllowAnonymousAttribute>() is not null;

    /// <summary>Device-scheme only endpoints (Flexis Desktop, ADR 060).</summary>
    public static bool IsDeviceOnly(ControllerActionDescriptor action) =>
        action.MethodInfo.GetCustomAttributes<AuthorizeAttribute>()
            .Any(item => item.AuthenticationSchemes == DeviceAuthenticationHandler.SchemeName);

    private static bool Has<T>(ControllerActionDescriptor action)
        where T : Attribute =>
        action.MethodInfo.GetCustomAttribute<T>() is not null || action.ControllerTypeInfo.GetCustomAttribute<T>() is not null;

    private static ObjectResult Problem(int status, string message) =>
        new(new ProblemDetails { Status = status, Title = message, Detail = message }) { StatusCode = status };
}

public static class GroupAccessHttpExtensions
{
    /// <summary>The access the <see cref="AccessFilter"/> resolved for this request.</summary>
    public static GroupAccess GroupAccess(this HttpContext http) =>
        http.Items.TryGetValue(typeof(GroupAccess), out var value) && value is GroupAccess access
            ? access
            : throw new AuthenticationFailedException("Session is no longer valid.");
}
