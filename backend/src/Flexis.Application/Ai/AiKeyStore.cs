using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.MailCheck;
using Flexis.Domain.Ai;

namespace Flexis.Application.Ai;

/// <summary>A saved key without its secret.</summary>
public sealed record AiKeyOption(Guid Id, string Name, AiProvider Provider);

/// <summary>A saved key with its decrypted secret, ready to call the provider.</summary>
public sealed record AiResolvedKey(Guid Id, string Name, AiProvider Provider, string Secret);

/// <param name="Key">The assigned key, or null when none is assigned (or it was deleted).</param>
public sealed record AiModelChoice(AiKeyOption? Key, AiProvider Provider, string Model, bool IsDefault);

/// <summary>Cost-effective default model per provider, used when a feature has no explicit model.</summary>
public static class AiModelDefaults
{
    public const string AnthropicCostEffective = "claude-haiku-5-5";

    public const string OpenAiCostEffective = "gpt-4.1-mini";

    public static string CostEffective(AiProvider provider) =>
        provider == AiProvider.Anthropic ? AnthropicCostEffective : OpenAiCostEffective;

    /// <summary>Models shown first in model pickers.</summary>
    public static readonly IReadOnlySet<string> Recommended = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
    {
        "gpt-4o-mini",
        "gpt-4o",
        "gpt-4.1-mini",
        "gpt-4.1",
        "claude-opus-5-5",
        "claude-sonnet-5-5",
        "claude-haiku-5-5"
    };

    /// <summary>
    /// Resolves the assigned key and the model to use. Keys are assigned on Settings → API keys; there is no
    /// automatic fallback. An empty model (or one for the other provider) picks the provider's cost-effective default.
    /// </summary>
    public static AiModelChoice Resolve(Guid? apiKeyId, string? model, IReadOnlyList<AiKeyOption> keys)
    {
        var key = apiKeyId is { } id ? keys.FirstOrDefault(item => item.Id == id) : null;
        var provider = key?.Provider ?? AiProvider.Anthropic;
        var trimmed = model?.Trim() ?? string.Empty;
        var fits = trimmed.Length > 0 && IsClaudeModel(trimmed) == (provider == AiProvider.Anthropic);
        return fits
            ? new AiModelChoice(key, provider, trimmed, false)
            : new AiModelChoice(key, provider, CostEffective(provider), true);
    }

    public static bool IsClaudeModel(string model) => model.StartsWith("claude-", StringComparison.OrdinalIgnoreCase);

    /// <summary>Validates a model id against a provider. Empty is allowed and means the default.</summary>
    public static string ValidateModel(string? raw, AiProvider provider)
    {
        var model = raw?.Trim() ?? string.Empty;
        if (model.Length == 0)
        {
            return model;
        }

        if (model.Length > 128 || model.Any(char.IsWhiteSpace))
        {
            throw new ValidationFailedException("Model id is not valid.");
        }

        if (IsClaudeModel(model) != (provider == AiProvider.Anthropic))
        {
            throw new ValidationFailedException(provider == AiProvider.Anthropic
                ? "This is a Claude key. Pick a Claude model (claude-...)."
                : "This is an OpenAI key. Pick an OpenAI model, not a Claude one.");
        }

        return model;
    }

    public static string Slug(AiProvider provider) => provider == AiProvider.Anthropic ? "anthropic" : "openai";

    public static string DisplayName(AiProvider provider) => provider == AiProvider.Anthropic ? "Claude" : "OpenAI";

    public static AiProvider? ParseSlug(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            null or "" or "auto" => null,
            "openai" => AiProvider.OpenAi,
            "anthropic" or "claude" => AiProvider.Anthropic,
            _ => throw new ValidationFailedException("Choose OpenAI or Claude as the AI provider.")
        };
    }
}

/// <summary>Reads the user's saved API keys (Settings → API keys) for AI features.</summary>
public sealed class AiKeyStore
{
    private readonly IAiApiKeyRepository _keys;
    private readonly IGoogleTokenProtector _protector;

    public AiKeyStore(IAiApiKeyRepository keys, IGoogleTokenProtector protector)
    {
        _keys = keys;
        _protector = protector;
    }

    /// <summary>Saved keys ordered by name, without secrets.</summary>
    public async Task<IReadOnlyList<AiKeyOption>> ListOptionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        return (await _keys.ListAsync(userId, cancellationToken))
            .Select(key => new AiKeyOption(key.Id, key.Name, key.Provider))
            .ToArray();
    }

    /// <summary>Decrypts a saved key. Throws a message naming where to fix it when the key is gone or mistyped.</summary>
    public async Task<AiResolvedKey> ResolveAsync(Guid userId, Guid apiKeyId, CancellationToken cancellationToken)
    {
        var key = await _keys.GetAsync(userId, apiKeyId, cancellationToken)
            ?? throw new ValidationFailedException("The chosen API key was deleted. Pick another one, or add one on Settings → API keys.");
        var secret = _protector.Unprotect(key.KeyProtected);
        var mismatch = AiKeySecrets.MismatchReason(key.Provider, secret);
        if (mismatch is not null)
        {
            throw new ValidationFailedException($"API key \"{key.Name}\": {mismatch} Fix it on Settings → API keys.");
        }

        return new AiResolvedKey(key.Id, key.Name, key.Provider, secret);
    }
}

/// <summary>Checks that a secret looks like a key for its provider.</summary>
public static class AiKeySecrets
{
    /// <summary>Returns why the secret does not fit the provider, or null when it looks right.</summary>
    public static string? MismatchReason(AiProvider provider, string secret)
    {
        var value = secret.Trim();
        if (value.StartsWith("sk-ant-", StringComparison.Ordinal))
        {
            // Any sk-ant- credential the API accepts (sk-ant-api…, sk-ant-usr…) is a Claude key.
            // Whether it actually works is checked by Test, not by its prefix.
            return provider == AiProvider.OpenAi ? "it is a Claude (sk-ant-) key saved as OpenAI." : null;
        }

        return provider == AiProvider.Anthropic
            ? "Claude keys start with sk-ant-. Create one at console.anthropic.com."
            : null;
    }

    /// <summary>Masked form for display, e.g. sk-ant-api…x7Qa.</summary>
    public static string Hint(string secret)
    {
        var value = secret.Trim();
        if (value.Length <= 12)
        {
            return "…";
        }

        var prefix = value.StartsWith("sk-ant-", StringComparison.Ordinal) ? value[..10]
            : value.StartsWith("sk-proj-", StringComparison.Ordinal) ? value[..8]
            : value[..3];
        return $"{prefix}…{value[^4..]}";
    }
}
