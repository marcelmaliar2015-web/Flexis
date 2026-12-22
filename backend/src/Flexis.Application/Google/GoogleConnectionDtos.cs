namespace Flexis.Application.Google;

public sealed record GoogleConnectionStatusDto(
    bool Configured,
    bool Connected,
    string? GoogleEmail,
    DateTimeOffset? ConnectedAt,
    IReadOnlyList<string> Capabilities,
    IReadOnlyList<GoogleFallbackClientDto> FallbackClients);

public sealed record GoogleFallbackClientDto(
    Guid ClientCredentialId,
    string Label,
    bool IsMain,
    bool Linked,
    DateTimeOffset? RateLimitedUntil);

public sealed record GoogleConnectStartRequest(string ReturnUrl);

public sealed record GoogleConnectStartDto(string AuthorizationUrl);
