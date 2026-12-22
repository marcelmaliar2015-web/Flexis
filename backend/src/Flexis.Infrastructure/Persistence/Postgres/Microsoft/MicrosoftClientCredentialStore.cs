using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.Microsoft;
using Flexis.Domain.Microsoft;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Flexis.Infrastructure.Persistence.Postgres.Microsoft;

internal sealed class MicrosoftClientCredentialStore : IMicrosoftClientCredentialStore
{
    private readonly FlexisDbContext _db;
    private readonly IGoogleTokenProtector _protector;
    private readonly MicrosoftOAuthSettings _options;

    public MicrosoftClientCredentialStore(
        FlexisDbContext db,
        IGoogleTokenProtector protector,
        IOptions<MicrosoftOAuthSettings> options)
    {
        _db = db;
        _protector = protector;
        _options = options.Value;
    }

    public async Task<MicrosoftClientPair?> GetAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var stored = await CurrentAsync(groupId, cancellationToken) ?? await FlexisAsync(cancellationToken);
        if (stored is not null
            && !string.IsNullOrWhiteSpace(stored.ClientId)
            && !string.IsNullOrWhiteSpace(stored.ClientSecretProtected))
        {
            return new MicrosoftClientPair(stored.ClientId, _protector.Unprotect(stored.ClientSecretProtected));
        }

        if (!string.IsNullOrWhiteSpace(_options.ClientId) && !string.IsNullOrWhiteSpace(_options.ClientSecret))
        {
            return new MicrosoftClientPair(_options.ClientId, _options.ClientSecret);
        }

        return null;
    }

    public async Task<MicrosoftClientSettingsDto> GetPublicAsync(Guid groupId, CancellationToken cancellationToken)
    {
        var pair = await GetAsync(groupId, cancellationToken);
        var inherited = await CurrentAsync(groupId, cancellationToken) is null
            && !await IsFlexisAsync(groupId, cancellationToken);
        if (pair is null)
        {
            return new MicrosoftClientSettingsDto(string.Empty, false, inherited);
        }

        return new MicrosoftClientSettingsDto(pair.ClientId, true, inherited);
    }

    public async Task SaveAsync(Guid groupId, SaveMicrosoftClientSettingsRequest request, CancellationToken cancellationToken)
    {
        var clientId = request.ClientId?.Trim() ?? string.Empty;
        if (clientId.Length is 0 or > 256)
        {
            throw new ValidationFailedException("Client ID is required and must be at most 256 characters.");
        }

        var stored = await CurrentAsync(groupId, cancellationToken);
        var secret = request.ClientSecret?.Trim() ?? string.Empty;
        if (secret.Length == 0)
        {
            if (stored is not null)
            {
                stored.Replace(clientId, stored.ClientSecretProtected);
                await _db.SaveChangesAsync(cancellationToken);
                return;
            }

            // The configured secret belongs to the Flexis group's app; other groups bring their own.
            if (string.IsNullOrWhiteSpace(_options.ClientSecret) || !await IsFlexisAsync(groupId, cancellationToken))
            {
                throw new ValidationFailedException("Client secret is required.");
            }

            secret = _options.ClientSecret;
        }

        var protectedSecret = _protector.Protect(secret);
        if (stored is null)
        {
            await _db.MicrosoftClientCredentials.AddAsync(
                MicrosoftClientCredentials.Create(groupId, clientId, protectedSecret),
                cancellationToken);
        }
        else
        {
            stored.Replace(clientId, protectedSecret);
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    private Task<MicrosoftClientCredentials?> CurrentAsync(Guid groupId, CancellationToken cancellationToken)
    {
        return _db.MicrosoftClientCredentials
            .Where(credentials => credentials.GroupId == groupId)
            .OrderBy(credentials => credentials.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    /// <summary>The Flexis group's client: the fallback for groups without their own (ADR 061).</summary>
    private Task<MicrosoftClientCredentials?> FlexisAsync(CancellationToken cancellationToken)
    {
        return _db.MicrosoftClientCredentials
            .Where(credentials => _db.Groups.Any(group =>
                group.Id == credentials.GroupId && group.Slug == Flexis.Domain.Groups.Group.FlexisSlug))
            .OrderBy(credentials => credentials.Id)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private Task<bool> IsFlexisAsync(Guid groupId, CancellationToken cancellationToken)
    {
        return _db.Groups.AnyAsync(
            group => group.Id == groupId && group.Slug == Flexis.Domain.Groups.Group.FlexisSlug,
            cancellationToken);
    }
}
