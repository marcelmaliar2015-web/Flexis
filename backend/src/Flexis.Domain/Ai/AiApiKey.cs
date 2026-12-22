namespace Flexis.Domain.Ai;

/// <summary>
/// A named AI API key (Claude or OpenAI) saved once on Settings → API keys and picked by name in
/// Mail Check and resume generation. The secret is stored encrypted.
/// </summary>
public sealed class AiApiKey
{
    public const int MaxNameLength = 80;

    private AiApiKey()
    {
        Name = string.Empty;
        KeyProtected = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Name { get; private set; }

    public AiProvider Provider { get; private set; }

    public string KeyProtected { get; private set; }

    /// <summary>When on, Flexis stops using this key for the rest of the day once its spend reaches the limit.</summary>
    public bool DailyLimitEnabled { get; private set; }

    /// <summary>Daily spend limit in USD (estimated at list prices); kept when the limit is switched off.</summary>
    public decimal DailyLimitUsd { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static AiApiKey Create(Guid userId, string name, AiProvider provider, string keyProtected)
    {
        var now = DateTimeOffset.UtcNow;
        return new AiApiKey
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = name,
            Provider = provider,
            KeyProtected = keyProtected,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public void Rename(string name)
    {
        Name = name;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void SetDailyLimit(bool enabled, decimal usd)
    {
        DailyLimitEnabled = enabled;
        DailyLimitUsd = usd;
        UpdatedAt = DateTimeOffset.UtcNow;
    }

    public void ReplaceKey(AiProvider provider, string keyProtected)
    {
        Provider = provider;
        KeyProtected = keyProtected;
        UpdatedAt = DateTimeOffset.UtcNow;
    }
}
