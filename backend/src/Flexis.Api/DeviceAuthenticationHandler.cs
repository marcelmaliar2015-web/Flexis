using System.Security.Claims;
using System.Text.Encodings.Web;
using Flexis.Application.Desktop;
using Microsoft.AspNetCore.Authentication;
using Microsoft.Extensions.Options;

namespace Flexis.Api;

/// <summary>
/// "Authorization: Device &lt;token&gt;" for Flexis Desktop (ADR 060). Only the desktop endpoints accept this scheme,
/// so a device token can never call the rest of the API.
/// </summary>
public sealed class DeviceAuthenticationHandler : AuthenticationHandler<AuthenticationSchemeOptions>
{
    public const string SchemeName = "Device";
    public const string DeviceIdClaim = "flexis:device";

    public DeviceAuthenticationHandler(
        IOptionsMonitor<AuthenticationSchemeOptions> options,
        ILoggerFactory logger,
        UrlEncoder encoder)
        : base(options, logger, encoder)
    {
    }

    protected override async Task<AuthenticateResult> HandleAuthenticateAsync()
    {
        var header = Request.Headers.Authorization.ToString();
        const string prefix = SchemeName + " ";
        if (!header.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
        {
            return AuthenticateResult.NoResult();
        }

        var token = header[prefix.Length..].Trim();
        var desktop = Context.RequestServices.GetRequiredService<DesktopService>();
        var device = await desktop.AuthenticateAsync(
            token,
            RequestContext.ClientIp(Request),
            Request.Headers["X-Flexis-App-Version"].ToString(),
            Context.RequestAborted);
        if (device is null)
        {
            return AuthenticateResult.Fail("This device is not paired, or it was signed out.");
        }

        var identity = new ClaimsIdentity(
            [
                new Claim(ClaimTypes.NameIdentifier, device.UserId.ToString()),
                new Claim(DeviceIdClaim, device.Id.ToString())
            ],
            SchemeName);
        return AuthenticateResult.Success(new AuthenticationTicket(new ClaimsPrincipal(identity), SchemeName));
    }
}

/// <summary>Who is asking and how the server is reached from outside (behind nginx).</summary>
public static class RequestContext
{
    public static string ClientIp(HttpRequest request)
    {
        var real = request.Headers["X-Real-IP"].ToString();
        if (real.Length > 0)
        {
            return real;
        }

        var forwarded = request.Headers["X-Forwarded-For"].ToString().Split(',')[0].Trim();
        return forwarded.Length > 0 ? forwarded : request.HttpContext.Connection.RemoteIpAddress?.ToString() ?? string.Empty;
    }

    /// <summary>https://host as the browser and the desktop app see it.</summary>
    public static string PublicBaseUrl(HttpRequest request)
    {
        var proto = request.Headers["X-Forwarded-Proto"].ToString().Split(',')[0].Trim();
        var host = request.Headers["X-Forwarded-Host"].ToString().Split(',')[0].Trim();
        if (proto is not ("http" or "https"))
        {
            proto = request.Scheme;
        }

        if (host.Length == 0 || !host.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '.' or '-' or ':' or '[' or ']'))
        {
            host = request.Host.Value ?? "localhost";
        }

        return $"{proto}://{host}";
    }
}
