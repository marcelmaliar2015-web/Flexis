using Flexis.Application.Common;

namespace Flexis.Application.Users;

/// <summary>The signed-in user's own account. Managing other users lives in Groups (ADR 061).</summary>
public sealed class UserManagementService
{
    private readonly IUserRepository _users;
    private readonly IUserPasswordHasher _passwordHasher;

    public UserManagementService(IUserRepository users, IUserPasswordHasher passwordHasher)
    {
        _users = users;
        _passwordHasher = passwordHasher;
    }

    public async Task<UserDto> UpdateCurrentAsync(
        Guid id,
        UpdateCurrentUserRequest request,
        CancellationToken cancellationToken)
    {
        var displayName = UserRules.NormalizeDisplayName(request.DisplayName);
        var timeZoneId = UserRules.NormalizeTimeZoneId(request.TimeZoneId);
        var user = await _users.GetByIdAsync(id, cancellationToken);
        if (user is null || !user.IsActive)
        {
            throw new AuthenticationFailedException("Session is no longer valid.");
        }

        user.SetDisplayName(displayName);
        user.SetTimeZoneId(timeZoneId);
        if (!string.IsNullOrWhiteSpace(request.Password))
        {
            UserRules.EnsurePassword(request.Password);
            user.SetPasswordHash(_passwordHasher.Hash(request.Password));
        }

        await _users.SaveChangesAsync(cancellationToken);
        return UserMapper.ToDto(user);
    }
}
