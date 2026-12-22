namespace Flexis.Application.Users;

public sealed record UpdateCurrentUserRequest(
    string DisplayName,
    string? Password,
    string TimeZoneId);
