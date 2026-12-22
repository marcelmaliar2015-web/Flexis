using Flexis.Api.Access;
using Flexis.Application.Auth;
using Flexis.Application.Common;
using Flexis.Application.Groups;
using Flexis.Application.Users;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Flexis.Api.Controllers;

[ApiController]
[UserScoped]
[Route("api/auth")]
public sealed class AuthController : FlexisControllerBase
{
    [AllowAnonymous]
    [HttpPost("sign-in")]
    public Task<SignInResultDto> SignIn(
        [FromBody] SignInRequest request,
        [FromServices] AuthService auth,
        CancellationToken cancellationToken)
    {
        return auth.SignInAsync(request, cancellationToken);
    }

    /// <summary>The user, their groups, the active group with effective permissions, and impersonation (ADR 061).</summary>
    [HttpGet("me")]
    public Task<SessionDto> Me(
        [FromServices] AuthService auth,
        CancellationToken cancellationToken)
    {
        return auth.GetSessionAsync(Access, cancellationToken);
    }

    [HttpPut("me")]
    public Task<UserDto> UpdateMe(
        [FromBody] UpdateCurrentUserRequest request,
        [FromServices] UserManagementService users,
        CancellationToken cancellationToken)
    {
        if (Access.IsImpersonating && !string.IsNullOrWhiteSpace(request.Password))
        {
            throw new ForbiddenException("The password cannot be changed while viewing as another user.");
        }

        return users.UpdateCurrentAsync(CurrentUserId(), request, cancellationToken);
    }

    /// <summary>Makes a group the default for requests that name none (new tabs, the desktop app's links).</summary>
    [HttpPut("active-group")]
    public async Task<SessionDto> SwitchGroup(
        [FromBody] SwitchGroupRequest request,
        [FromServices] GroupAccessResolver resolver,
        [FromServices] AuthService auth,
        CancellationToken cancellationToken)
    {
        var access = await resolver.ResolveAsync(
            CurrentUserId(),
            request.GroupId,
            Access.Impersonation?.Id,
            strict: true,
            cancellationToken);
        if (!access.IsImpersonating)
        {
            await auth.SwitchGroupAsync(access, cancellationToken);
        }

        return await auth.GetSessionAsync(access, cancellationToken);
    }

    /// <summary>Ends the impersonation this token belongs to; the web app then restores the Super Admin's own token.</summary>
    [HttpPost("impersonation/exit")]
    public async Task<IActionResult> ExitImpersonation(
        [FromServices] ImpersonationService impersonation,
        CancellationToken cancellationToken)
    {
        if (Access.Impersonation is not { } session)
        {
            throw new ValidationFailedException("You are not viewing as another user.");
        }

        await impersonation.EndAsync(session.Id, "exit", cancellationToken);
        return NoContent();
    }
}
