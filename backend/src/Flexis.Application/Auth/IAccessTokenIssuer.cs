using Flexis.Domain.Groups;
using Flexis.Domain.Users;

namespace Flexis.Application.Auth;

public interface IAccessTokenIssuer
{
    string Issue(User user);

    /// <summary>A token whose subject is the impersonated user, carrying the session and the Super Admin (ADR 061).</summary>
    string IssueImpersonation(User target, ImpersonationSession session);
}
