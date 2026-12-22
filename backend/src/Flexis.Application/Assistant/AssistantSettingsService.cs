using System.Collections.Concurrent;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Flexis.Domain.Ai;
using Flexis.Domain.Assistant;

namespace Flexis.Application.Assistant;

/// <summary>Stores each group's assistant settings (one row per group).</summary>
public interface IAssistantSettingsStore
{
    Task<AssistantGroupSettings?> GetAsync(Guid groupId, CancellationToken cancellationToken);

    /// <summary>Inserts or updates the group's row.</summary>
    Task SaveAsync(AssistantGroupSettings settings, CancellationToken cancellationToken);
}

/// <summary>
/// Process-memory store: the fallback when Infrastructure's Postgres store (table assistant_settings) isn't
/// registered, e.g. in unit tests. Settings reset when the process restarts.
/// </summary>
public sealed class InMemoryAssistantSettingsStore : IAssistantSettingsStore
{
    private readonly ConcurrentDictionary<Guid, AssistantGroupSettings> _rows = new();

    public Task<AssistantGroupSettings?> GetAsync(Guid groupId, CancellationToken cancellationToken) =>
        Task.FromResult(_rows.TryGetValue(groupId, out var row) ? row : null);

    public Task SaveAsync(AssistantGroupSettings settings, CancellationToken cancellationToken)
    {
        _rows[settings.GroupId] = settings;
        return Task.CompletedTask;
    }
}

/// <summary>Models the assistant uses when none is picked: the newest general model of each provider.</summary>
public static class AssistantModels
{
    public const string AnthropicDefault = "claude-opus-5-5";
    public const string OpenAiDefault = "gpt-5.4";

    public static string Default(AiProvider provider) =>
        provider == AiProvider.Anthropic ? AnthropicDefault : OpenAiDefault;

    public static IReadOnlyDictionary<string, string> Defaults { get; } = new Dictionary<string, string>
    {
        [AiModelDefaults.Slug(AiProvider.Anthropic)] = AnthropicDefault,
        [AiModelDefaults.Slug(AiProvider.OpenAi)] = OpenAiDefault
    };
}

/// <summary>Everything a chat needs: the settings, the decrypted key and the model.</summary>
public sealed record AssistantRuntime(AssistantGroupSettings Settings, AiResolvedKey Key, string Model);

/// <summary>Why the assistant can't answer right now. <see cref="Code"/> matches <see cref="AssistantErrorEventDto"/>.</summary>
public sealed class AssistantUnavailableException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}

/// <summary>Settings → AI assistant (ADR 062): read by members, changed with Integrations Edit.</summary>
public sealed class AssistantSettingsService
{
    public const int MaxDailyMessageLimit = 1000;

    private readonly IAssistantSettingsStore _store;
    private readonly AiKeyStore _keys;

    public AssistantSettingsService(IAssistantSettingsStore store, AiKeyStore keys)
    {
        _store = store;
        _keys = keys;
    }

    public async Task<AssistantGroupSettings> LoadAsync(Guid groupId, CancellationToken cancellationToken) =>
        await _store.GetAsync(groupId, cancellationToken) ?? AssistantGroupSettings.CreateDefault(groupId);

    public async Task<AssistantSettingsDto> GetAsync(Guid groupId, bool canEdit, CancellationToken cancellationToken)
    {
        var settings = await LoadAsync(groupId, cancellationToken);
        var keys = await _keys.ListOptionsAsync(groupId, cancellationToken);
        return ToDto(settings, keys, canEdit);
    }

    public async Task<AssistantSettingsDto> UpdateAsync(
        Guid groupId,
        Guid userId,
        AssistantSettingsUpdate update,
        CancellationToken cancellationToken)
    {
        var keys = await _keys.ListOptionsAsync(groupId, cancellationToken);
        AiKeyOption? key = null;
        if (update.ApiKeyId is { } keyId)
        {
            key = keys.FirstOrDefault(item => item.Id == keyId)
                ?? throw new ValidationFailedException("That API key is not one of this group's keys. Pick another one.");
        }

        if (update.Enabled && key is null)
        {
            throw new ValidationFailedException("Choose an AI key before turning the assistant on.");
        }

        var model = key is null ? string.Empty : AiModelDefaults.ValidateModel(update.Model, key.Provider);
        if (model.Length > AssistantGroupSettings.MaxModelLength)
        {
            throw new ValidationFailedException("Model id is too long.");
        }

        var style = ParseStyle(update.AnswerStyle);
        var maxResults = update.MaxResults ?? AssistantGroupSettings.DefaultMaxResults;
        if (maxResults < AssistantGroupSettings.MinMaxResults || maxResults > AssistantGroupSettings.MaxMaxResults)
        {
            throw new ValidationFailedException(
                $"Max results must be between {AssistantGroupSettings.MinMaxResults} and {AssistantGroupSettings.MaxMaxResults}.");
        }

        if (update.DailyMessageLimit is { } limit && (limit < 1 || limit > MaxDailyMessageLimit))
        {
            throw new ValidationFailedException($"Daily limit per member must be between 1 and {MaxDailyMessageLimit}, or empty for no limit.");
        }

        var settings = await LoadAsync(groupId, cancellationToken);
        settings.Update(update.Enabled, key?.Id, model, style, maxResults, update.DailyMessageLimit, userId, DateTimeOffset.UtcNow);
        await _store.SaveAsync(settings, cancellationToken);
        return ToDto(settings, keys, canEdit: true);
    }

    /// <summary>Settings, decrypted key and model for a chat. Throws <see cref="AssistantUnavailableException"/>.</summary>
    public async Task<AssistantRuntime> ResolveAsync(Guid groupId, bool requireEnabled, CancellationToken cancellationToken)
    {
        var settings = await LoadAsync(groupId, cancellationToken);
        if (requireEnabled && !settings.Enabled)
        {
            throw new AssistantUnavailableException(
                "disabled",
                "Ask AI is turned off for this group. An admin can turn it on in Settings → AI assistant.");
        }

        if (settings.ApiKeyId is not { } keyId)
        {
            throw new AssistantUnavailableException(
                "no-key",
                "No AI key is set for the assistant. An admin can choose one in Settings → AI assistant.");
        }

        AiResolvedKey key;
        try
        {
            key = await _keys.ResolveAsync(groupId, keyId, cancellationToken);
        }
        catch (ValidationFailedException exception)
        {
            throw new AssistantUnavailableException("key-problem", exception.Message);
        }
        catch (Exception exception) when (exception is System.Security.Cryptography.CryptographicException
            or FormatException or ArgumentException)
        {
            // The stored key can't be decrypted (damaged, or saved under another protection key).
            throw new AssistantUnavailableException(
                "key-problem",
                "The assistant's API key can't be read. Save it again on Settings → API keys.");
        }

        var model = settings.Model.Length > 0 && AiModelDefaults.IsClaudeModel(settings.Model) == (key.Provider == AiProvider.Anthropic)
            ? settings.Model
            : AssistantModels.Default(key.Provider);
        return new AssistantRuntime(settings, key, model);
    }

    private static AssistantSettingsDto ToDto(AssistantGroupSettings settings, IReadOnlyList<AiKeyOption> keys, bool canEdit)
    {
        var key = settings.ApiKeyId is { } id ? keys.FirstOrDefault(item => item.Id == id) : null;
        var provider = key?.Provider;
        var modelFits = provider is not null && settings.Model.Length > 0
            && AiModelDefaults.IsClaudeModel(settings.Model) == (provider == AiProvider.Anthropic);
        var effective = provider is { } p ? modelFits ? settings.Model : AssistantModels.Default(p) : string.Empty;
        var (status, detail) = (settings.Enabled, settings.ApiKeyId, key) switch
        {
            (_, not null, null) => ("problem", "The chosen API key was deleted. Pick another one."),
            (false, _, _) => ("disabled", "Ask AI is off. Members can still use Search."),
            (true, null, _) => ("no-key", "Choose an AI key to turn on Ask AI."),
            _ => ("ready", null)
        };
        return new AssistantSettingsDto(
            settings.Enabled,
            settings.ApiKeyId,
            provider is { } slug ? AiModelDefaults.Slug(slug) : null,
            settings.Model,
            effective,
            !modelFits,
            settings.AnswerStyle == AssistantAnswerStyle.Detailed ? "detailed" : "concise",
            settings.MaxResults,
            settings.DailyMessageLimit,
            settings.UpdatedAt == DateTimeOffset.UnixEpoch ? null : settings.UpdatedAt,
            status,
            detail,
            canEdit,
            keys.Select(item => new AssistantKeyOptionDto(item.Id, item.Name, AiModelDefaults.Slug(item.Provider))).ToList(),
            AssistantModels.Defaults);
    }

    private static AssistantAnswerStyle ParseStyle(string? value) => value?.Trim().ToLowerInvariant() switch
    {
        null or "" or "concise" => AssistantAnswerStyle.Concise,
        "detailed" => AssistantAnswerStyle.Detailed,
        _ => throw new ValidationFailedException("Answer style must be Concise or Detailed.")
    };
}
