using Flexis.Domain.Users;

namespace Flexis.Application.Users;

public static class UserMapper
{
    public static UserDto ToDto(User user)
    {
        return new UserDto(
            user.Id,
            user.Email,
            user.DisplayName,
            user.IsSuperAdmin,
            user.IsActive,
            user.TimeZoneId,
            user.CreatedAt);
    }
}
