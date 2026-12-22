using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;

namespace Flexis.Application.Google;

public sealed record GoogleAccessTokenOwner(Guid GoogleConnectionId, Guid? ClientCredentialId);

/// <summary>
/// Maps issued Job Application access tokens (by hash) to their connection and client, so the Sheets
/// HTTP layer can find fallback tokens for the same Google account.
/// </summary>
public sealed class GoogleAccessTokenRegistry
{
    private const int PruneThreshold = 1000;

    // Owners stay known for a while after a token expires, so a request that hits 401 mid-run can still be
    // traced back to its connection and retried with a fresh token.
    private static readonly TimeSpan ExpiredGrace = TimeSpan.FromHours(12);

    private readonly ConcurrentDictionary<string, (GoogleAccessTokenOwner Owner, DateTimeOffset ExpiresAt)> _owners =
        new(StringComparer.Ordinal);

    private readonly ConcurrentDictionary<string, (string Token, DateTimeOffset ExpiresAt)> _replacements =
        new(StringComparer.Ordinal);

    public void Register(string accessToken, GoogleAccessTokenOwner owner, DateTimeOffset expiresAt)
    {
        if (_owners.Count >= PruneThreshold || _replacements.Count >= PruneThreshold)
        {
            PruneExpired();
        }

        _owners[Hash(accessToken)] = (owner, expiresAt);
    }

    public bool TryGetOwner(string accessToken, out GoogleAccessTokenOwner? owner)
    {
        if (_owners.TryGetValue(Hash(accessToken), out var entry) && entry.ExpiresAt > DateTimeOffset.UtcNow)
        {
            owner = entry.Owner;
            return true;
        }

        owner = null;
        return false;
    }

    /// <summary>Finds the owner even when the token already expired (used to refresh after a 401).</summary>
    public bool TryGetOwnerForRefresh(string accessToken, out GoogleAccessTokenOwner? owner)
    {
        if (_owners.TryGetValue(Hash(accessToken), out var entry)
            && entry.ExpiresAt.Add(ExpiredGrace) > DateTimeOffset.UtcNow)
        {
            owner = entry.Owner;
            return true;
        }

        owner = null;
        return false;
    }

    /// <summary>Records that <paramref name="expiredToken"/> was replaced, so later requests can switch up-front.</summary>
    public void RememberReplacement(string expiredToken, string freshToken, DateTimeOffset freshExpiresAt)
    {
        _replacements[Hash(expiredToken)] = (freshToken, freshExpiresAt);
    }

    /// <summary>The fresh token that replaced <paramref name="accessToken"/>, while it is still valid.</summary>
    public bool TryGetReplacement(string accessToken, out string? freshToken)
    {
        if (_replacements.TryGetValue(Hash(accessToken), out var entry)
            && entry.ExpiresAt > DateTimeOffset.UtcNow.AddMinutes(1))
        {
            freshToken = entry.Token;
            return true;
        }

        freshToken = null;
        return false;
    }

    private void PruneExpired()
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var pair in _owners)
        {
            if (pair.Value.ExpiresAt.Add(ExpiredGrace) <= now)
            {
                _owners.TryRemove(pair);
            }
        }

        foreach (var pair in _replacements)
        {
            if (pair.Value.ExpiresAt <= now)
            {
                _replacements.TryRemove(pair);
            }
        }
    }

    private static string Hash(string accessToken)
    {
        return Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(accessToken)));
    }
}
