namespace Flexis.Application.Google;

/// <summary>A Google Cloud OAuth client. <see cref="Id"/> is null for the client from configuration.</summary>
public sealed record GoogleClientPair(Guid? Id, string Label, string ClientId, string ClientSecret);

/// <param name="Inherited">True when the group has no client of its own and uses Flexis's (ADR 061).</param>
public sealed record GoogleClientSettingsDto(string ClientId, bool HasSecret, bool Inherited = false);

public sealed record GoogleClientItemDto(
    Guid Id,
    string Label,
    string ClientId,
    int Priority,
    bool HasSecret,
    int ConnectionCount);

public sealed record SaveGoogleClientRequest(string? Label, string ClientId, string? ClientSecret);

public enum GoogleClientMoveDirection
{
    Up = 0,
    Down = 1,
}

public sealed record MoveGoogleClientRequest(GoogleClientMoveDirection Direction);

/// <summary>
/// Google Cloud OAuth clients per group (ADR 061). A group without clients of its own uses the Flexis group's;
/// Flexis without clients uses configuration.
/// </summary>
public interface IGoogleClientCredentialStore
{
    /// <summary>The client new connections use: lowest priority saved client, else configuration.</summary>
    Task<GoogleClientPair?> GetPrimaryAsync(Guid groupId, CancellationToken cancellationToken);

    /// <summary>
    /// The client that issued a connection's tokens. Null id means a connection made before clients were
    /// recorded, which resolves to the primary client. Returns null when the recorded client was removed.
    /// </summary>
    Task<GoogleClientPair?> GetForConnectionAsync(Guid groupId, Guid? clientCredentialId, CancellationToken cancellationToken);

    /// <summary>Saved clients ordered by priority.</summary>
    Task<IReadOnlyList<GoogleClientPair>> ListAsync(Guid groupId, CancellationToken cancellationToken);

    Task<GoogleClientSettingsDto> GetPublicAsync(Guid groupId, CancellationToken cancellationToken);

    /// <summary>The group's own clients (empty when it inherits Flexis's).</summary>
    Task<IReadOnlyList<GoogleClientItemDto>> ListPublicAsync(Guid groupId, CancellationToken cancellationToken);

    Task<GoogleClientItemDto> CreateAsync(Guid groupId, SaveGoogleClientRequest request, CancellationToken cancellationToken);

    Task<GoogleClientItemDto> UpdateAsync(
        Guid groupId,
        Guid id,
        SaveGoogleClientRequest request,
        CancellationToken cancellationToken);

    Task DeleteAsync(Guid groupId, Guid id, CancellationToken cancellationToken);

    Task MoveAsync(Guid groupId, Guid id, GoogleClientMoveDirection direction, CancellationToken cancellationToken);
}
