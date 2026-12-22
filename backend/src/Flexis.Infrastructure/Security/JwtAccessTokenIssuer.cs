using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Flexis.Application.Auth;
using Flexis.Domain.Groups;
using Flexis.Domain.Users;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace Flexis.Infrastructure.Security;

internal sealed class JwtAccessTokenIssuer : IAccessTokenIssuer
{
    /// <summary>The Super Admin behind an impersonation token (ADR 061).</summary>
    public const string ImpersonatorClaim = "imp";

    /// <summary>The impersonation session id; checked on every request, so ending the session ends the token.</summary>
    public const string ImpersonationSessionClaim = "imp_sid";

    private readonly JwtSettings _settings;

    public JwtAccessTokenIssuer(IOptions<JwtSettings> settings)
    {
        _settings = settings.Value;
    }

    public string Issue(User user)
    {
        return Write(Claims(user), DateTime.UtcNow.AddMinutes(_settings.AccessTokenMinutes));
    }

    public string IssueImpersonation(User target, ImpersonationSession session)
    {
        var claims = Claims(target)
            .Append(new Claim(ImpersonatorClaim, session.SuperAdminId.ToString()))
            .Append(new Claim(ImpersonationSessionClaim, session.Id.ToString()));
        return Write(claims, session.ExpiresAt.UtcDateTime);
    }

    private static IEnumerable<Claim> Claims(User user) =>
    [
        new Claim(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
        new Claim(JwtRegisteredClaimNames.Email, user.Email),
        new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
        new Claim(ClaimTypes.Name, user.DisplayName)
    ];

    private string Write(IEnumerable<Claim> claims, DateTime expires)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(_settings.SigningKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var token = new JwtSecurityToken(
            _settings.Issuer,
            _settings.Audience,
            claims,
            expires: expires,
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }
}
