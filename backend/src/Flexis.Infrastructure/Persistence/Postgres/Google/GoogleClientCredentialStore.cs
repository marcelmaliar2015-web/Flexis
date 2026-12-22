using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.Google;
using Flexis.Domain.MailCheck;
using Flexis.Infrastructure.Google;
using Flexis.Infrastructure.Persistence.Postgres;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;

namespace Flexis.Infrastructure.Persistence.Postgres.Google;

internal sealed class GoogleClientCredentialStore : IGoogleClientCredentialStore
{
    private const int MaxLabelLength = 100;
    private const int MaxClientIdLength = 256;

    private readonly FlexisDbContext _db;
    private readonly IGoogleTokenProtector _protector;
    private readonly GoogleOAuthSettings _options;

    public GoogleClientCredentialStore(
        FlexisDbContext db,
        IGoogleTokenProtector protector,
        IOptions<GoogleOAuthSettings> options)
    {
        _db = db;
        _protector = protector;
        _options = options.Value;
    }

    public async Task<GoogleClientPair?> GetPrimaryAsync(CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().FirstOrDefaultAsync(cancellationToken);
        if (stored is not null)
        {
            return ToPair(stored);
        }

        return ConfiguredClient();
    }

    public async Task<GoogleClientPair?> GetForConnectionAsync(
        Guid? clientCredentialId,
        CancellationToken cancellationToken)
    {
        if (clientCredentialId is null)
        {
            return await GetPrimaryAsync(cancellationToken);
        }

        var stored = await _db.GoogleClientCredentials.FirstOrDefaultAsync(
            credentials => credentials.Id == clientCredentialId,
            cancellationToken);
        return stored is null ? null : ToPair(stored);
    }

    public async Task<IReadOnlyList<GoogleClientPair>> ListAsync(CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        return stored.Select(ToPair).ToList();
    }

    public async Task<GoogleClientSettingsDto> GetPublicAsync(CancellationToken cancellationToken)
    {
        var primary = await GetPrimaryAsync(cancellationToken);
        return primary is null
            ? new GoogleClientSettingsDto(string.Empty, false)
            : new GoogleClientSettingsDto(primary.ClientId, true);
    }

    public async Task<IReadOnlyList<GoogleClientItemDto>> ListPublicAsync(CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        var usage = await ConnectionCountsAsync(cancellationToken);
        return stored
            .Select(credentials => ToItem(credentials, usage.GetValueOrDefault(credentials.Id)))
            .ToList();
    }

    public async Task<GoogleClientItemDto> CreateAsync(
        SaveGoogleClientRequest request,
        CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        var clientId = RequireClientId(request.ClientId);
        var label = NormalizeLabel(request.Label, stored.Count);
        var secret = request.ClientSecret?.Trim() ?? string.Empty;
        if (secret.Length == 0)
        {
            var configured = ConfiguredClient();
            if (stored.Count > 0
                || configured is null
                || !string.Equals(configured.ClientId, clientId, StringComparison.Ordinal))
            {
                throw new ValidationFailedException("Client secret is required.");
            }

            secret = configured.ClientSecret;
        }

        EnsureUniqueClientId(stored, clientId, exceptId: null);
        var nextPriority = stored.Count == 0 ? 0 : stored.Max(credentials => credentials.Priority) + 1;
        var created = GoogleClientCredentials.Create(label, clientId, _protector.Protect(secret), nextPriority);
        await _db.GoogleClientCredentials.AddAsync(created, cancellationToken);
        await _db.SaveChangesAsync(cancellationToken);
        return ToItem(created, 0);
    }

    public async Task<GoogleClientItemDto> UpdateAsync(
        Guid id,
        SaveGoogleClientRequest request,
        CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        var credentials = stored.FirstOrDefault(item => item.Id == id)
            ?? throw new NotFoundException("Google Cloud client was not found.");
        var clientId = RequireClientId(request.ClientId);
        var label = NormalizeLabel(request.Label, stored.IndexOf(credentials));
        EnsureUniqueClientId(stored, clientId, exceptId: id);

        var usage = await ConnectionCountsAsync(cancellationToken);
        var connectionCount = usage.GetValueOrDefault(id);
        if (!string.Equals(credentials.ClientId, clientId, StringComparison.Ordinal))
        {
            var fallbackLinks = await _db.GoogleFallbackGrants.CountAsync(
                grant => grant.GoogleClientCredentialId == id,
                cancellationToken);
            if (connectionCount + fallbackLinks > 0)
            {
                throw new ValidationFailedException(
                    "Gmail connections are signed in with this client, so its Client ID cannot change. Add a new client instead.");
            }
        }

        var secret = request.ClientSecret?.Trim() ?? string.Empty;
        var protectedSecret = secret.Length == 0 ? credentials.ClientSecretProtected : _protector.Protect(secret);
        credentials.Replace(label, clientId, protectedSecret);
        await _db.SaveChangesAsync(cancellationToken);
        return ToItem(credentials, connectionCount);
    }

    public async Task DeleteAsync(Guid id, CancellationToken cancellationToken)
    {
        var credentials = await _db.GoogleClientCredentials.FirstOrDefaultAsync(item => item.Id == id, cancellationToken)
            ?? throw new NotFoundException("Google Cloud client was not found.");
        var usage = await ConnectionCountsAsync(cancellationToken);
        var connectionCount = usage.GetValueOrDefault(id);
        if (connectionCount > 0)
        {
            throw new ValidationFailedException(
                $"{connectionCount} Gmail connection(s) use this as their main client. Disconnect them before removing it.");
        }

        _db.GoogleClientCredentials.Remove(credentials);
        await _db.SaveChangesAsync(cancellationToken);
        await NormalizePrioritiesAsync(cancellationToken);
    }

    public async Task MoveAsync(Guid id, GoogleClientMoveDirection direction, CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        var index = stored.FindIndex(item => item.Id == id);
        if (index < 0)
        {
            throw new NotFoundException("Google Cloud client was not found.");
        }

        var target = direction == GoogleClientMoveDirection.Up ? index - 1 : index + 1;
        if (target < 0 || target >= stored.Count)
        {
            return;
        }

        (stored[index], stored[target]) = (stored[target], stored[index]);
        for (var position = 0; position < stored.Count; position += 1)
        {
            stored[position].SetPriority(position);
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    private IQueryable<GoogleClientCredentials> OrderedClients()
    {
        return _db.GoogleClientCredentials
            .OrderBy(credentials => credentials.Priority)
            .ThenBy(credentials => credentials.Id);
    }

    private async Task NormalizePrioritiesAsync(CancellationToken cancellationToken)
    {
        var stored = await OrderedClients().ToListAsync(cancellationToken);
        for (var position = 0; position < stored.Count; position += 1)
        {
            if (stored[position].Priority != position)
            {
                stored[position].SetPriority(position);
            }
        }

        await _db.SaveChangesAsync(cancellationToken);
    }

    private async Task<Dictionary<Guid, int>> ConnectionCountsAsync(CancellationToken cancellationToken)
    {
        var jobConnections = await _db.GoogleConnections
            .Where(connection => connection.GoogleClientCredentialId != null)
            .GroupBy(connection => connection.GoogleClientCredentialId!.Value)
            .Select(group => new { ClientId = group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);
        var mailConnections = await _db.MailConnections
            .Where(connection => connection.Provider == MailProvider.Gmail && connection.GoogleClientCredentialId != null)
            .GroupBy(connection => connection.GoogleClientCredentialId!.Value)
            .Select(group => new { ClientId = group.Key, Count = group.Count() })
            .ToListAsync(cancellationToken);

        var counts = new Dictionary<Guid, int>();
        foreach (var item in jobConnections.Concat(mailConnections))
        {
            counts[item.ClientId] = counts.GetValueOrDefault(item.ClientId) + item.Count;
        }

        return counts;
    }

    private GoogleClientPair? ConfiguredClient()
    {
        if (string.IsNullOrWhiteSpace(_options.ClientId) || string.IsNullOrWhiteSpace(_options.ClientSecret))
        {
            return null;
        }

        return new GoogleClientPair(null, "Configuration", _options.ClientId, _options.ClientSecret);
    }

    private GoogleClientPair ToPair(GoogleClientCredentials credentials)
    {
        return new GoogleClientPair(
            credentials.Id,
            credentials.Label,
            credentials.ClientId,
            _protector.Unprotect(credentials.ClientSecretProtected));
    }

    private static GoogleClientItemDto ToItem(GoogleClientCredentials credentials, int connectionCount)
    {
        return new GoogleClientItemDto(
            credentials.Id,
            credentials.Label,
            credentials.ClientId,
            credentials.Priority,
            !string.IsNullOrWhiteSpace(credentials.ClientSecretProtected),
            connectionCount);
    }

    private static string RequireClientId(string? clientId)
    {
        var trimmed = clientId?.Trim() ?? string.Empty;
        if (trimmed.Length is 0 or > MaxClientIdLength)
        {
            throw new ValidationFailedException("Client ID is required and must be at most 256 characters.");
        }

        return trimmed;
    }

    private static string NormalizeLabel(string? label, int position)
    {
        var trimmed = label?.Trim() ?? string.Empty;
        if (trimmed.Length == 0)
        {
            return position == 0 ? "Main" : $"Fallback {position}";
        }

        if (trimmed.Length > MaxLabelLength)
        {
            throw new ValidationFailedException("Label must be at most 100 characters.");
        }

        return trimmed;
    }

    private static void EnsureUniqueClientId(
        IReadOnlyList<GoogleClientCredentials> stored,
        string clientId,
        Guid? exceptId)
    {
        if (stored.Any(item => item.Id != exceptId && string.Equals(item.ClientId, clientId, StringComparison.Ordinal)))
        {
            throw new ValidationFailedException("This Client ID is already saved.");
        }
    }
}
