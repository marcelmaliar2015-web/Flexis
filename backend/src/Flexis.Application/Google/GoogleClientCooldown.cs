using System.Collections.Concurrent;

namespace Flexis.Application.Google;

/// <summary>
/// Remembers Google clients whose Sheets quota was exhausted so requests skip them until the cooldown ends.
/// A null client id is the client from configuration.
/// </summary>
public sealed class GoogleClientCooldown
{
    public static readonly TimeSpan DefaultCooldown = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan MinimumCooldown = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan MaximumCooldown = TimeSpan.FromMinutes(15);

    private readonly ConcurrentDictionary<Guid, DateTimeOffset> _coolingUntil = new();

    public void MarkExhausted(Guid? clientCredentialId, TimeSpan? retryAfter)
    {
        var duration = retryAfter ?? DefaultCooldown;
        if (duration < MinimumCooldown)
        {
            duration = MinimumCooldown;
        }
        else if (duration > MaximumCooldown)
        {
            duration = MaximumCooldown;
        }

        var until = DateTimeOffset.UtcNow.Add(duration);
        _coolingUntil.AddOrUpdate(Key(clientCredentialId), until, (_, current) => current > until ? current : until);
    }

    public bool IsCooling(Guid? clientCredentialId)
    {
        return CoolingUntil(clientCredentialId) is not null;
    }

    public DateTimeOffset? CoolingUntil(Guid? clientCredentialId)
    {
        var key = Key(clientCredentialId);
        if (!_coolingUntil.TryGetValue(key, out var until))
        {
            return null;
        }

        if (until > DateTimeOffset.UtcNow)
        {
            return until;
        }

        _coolingUntil.TryRemove(new KeyValuePair<Guid, DateTimeOffset>(key, until));
        return null;
    }

    private static Guid Key(Guid? clientCredentialId)
    {
        return clientCredentialId ?? Guid.Empty;
    }
}
