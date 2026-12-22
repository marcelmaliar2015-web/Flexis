namespace Flexis.Application.Google;

/// <summary>A Google Cloud OAuth client. <see cref="Id"/> is null for the client from configuration.</summary>
public sealed record GoogleClientPair(Guid? Id, string Label, string ClientId, string ClientSecret);

public sealed record GoogleClientSettingsDto(string ClientId, bool HasSecret);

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

public interface IGoogleClientCredentialStore
{
    /// <summary>The client new connections use: lowest priority saved client, else configuration.</summary>
    Task<GoogleClientPair?> GetPrimaryAsync(CancellationToken cancellationToken);

    /// <summary>
    /// The client that issued a connection's tokens. Null id means a connection made before clients were
    /// recorded, which resolves to the primary client. Returns null when the recorded client was removed.
    /// </summary>
    Task<GoogleClientPair?> GetForConnectionAsync(Guid? clientCredentialId, CancellationToken cancellationToken);

    /// <summary>Saved clients ordered by priority.</summary>
    Task<IReadOnlyList<GoogleClientPair>> ListAsync(CancellationToken cancellationToken);

    Task<GoogleClientSettingsDto> GetPublicAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<GoogleClientItemDto>> ListPublicAsync(CancellationToken cancellationToken);

    Task<GoogleClientItemDto> CreateAsync(SaveGoogleClientRequest request, CancellationToken cancellationToken);

    Task<GoogleClientItemDto> UpdateAsync(
        Guid id,
        SaveGoogleClientRequest request,
        CancellationToken cancellationToken);

    Task DeleteAsync(Guid id, CancellationToken cancellationToken);

    Task MoveAsync(Guid id, GoogleClientMoveDirection direction, CancellationToken cancellationToken);
}
