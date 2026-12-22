namespace Flexis.Application.Microsoft;

public sealed record MicrosoftClientPair(string ClientId, string ClientSecret);

/// <param name="Inherited">True when the group has no client of its own and uses Flexis's (ADR 061).</param>
public sealed record MicrosoftClientSettingsDto(string ClientId, bool HasSecret, bool Inherited = false);

public sealed record SaveMicrosoftClientSettingsRequest(string ClientId, string? ClientSecret);

public interface IMicrosoftClientCredentialStore
{
    /// <summary>The group's client, else the Flexis group's, else configuration.</summary>
    Task<MicrosoftClientPair?> GetAsync(Guid groupId, CancellationToken cancellationToken);

    Task<MicrosoftClientSettingsDto> GetPublicAsync(Guid groupId, CancellationToken cancellationToken);

    Task SaveAsync(Guid groupId, SaveMicrosoftClientSettingsRequest request, CancellationToken cancellationToken);
}
