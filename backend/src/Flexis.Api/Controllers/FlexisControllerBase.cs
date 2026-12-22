using Flexis.Api.Access;
using Flexis.Application.Groups;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

/// <summary>Controllers behind the <see cref="AccessFilter"/> (ADR 061).</summary>
public abstract class FlexisControllerBase : ControllerBase
{
    /// <summary>The caller, their active group and permissions.</summary>
    protected GroupAccess Access => HttpContext.GroupAccess();

    /// <summary>The active group: owner of all work data (stored in the data tables' UserId column).</summary>
    protected Guid CurrentGroupId() => Access.GroupId;

    /// <summary>The signed-in person (the impersonated user while impersonating).</summary>
    protected Guid CurrentUserId() => Access.UserId;
}
