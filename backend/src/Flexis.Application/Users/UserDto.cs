namespace Flexis.Application.Users;

public sealed record UserDto(
    Guid Id,
    string Email,
    string DisplayName,
    bool IsSuperAdmin,
    bool IsActive,
    string TimeZoneId,
    DateTimeOffset CreatedAt);
