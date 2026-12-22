using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Application.MailCheck;
using Flexis.Domain.Ai;
using Flexis.Domain.JobApplication;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.Ai;

/// <summary>Settings → API keys: add, rename, replace, delete, and test named Claude/OpenAI keys.</summary>
public sealed class AiApiKeyService
{
    private readonly IAiApiKeyRepository _keys;
    private readonly IGoogleTokenProtector _protector;
    private readonly AiKeyStore _store;
    private readonly IEnumerable<IMailClassifierGateway> _gateways;
    private readonly IMailCheckSettingsRepository _mailSettings;
    private readonly IJobResumeRepository _resume;
    private readonly IJobCatalogRepository _catalog;

    private readonly AiDailyLimitService _limits;
    private readonly IAiUsageRepository _usage;

    public AiApiKeyService(
        IAiApiKeyRepository keys,
        IGoogleTokenProtector protector,
        AiKeyStore store,
        IEnumerable<IMailClassifierGateway> gateways,
        IMailCheckSettingsRepository mailSettings,
        IJobResumeRepository resume,
        IJobCatalogRepository catalog,
        AiDailyLimitService limits,
        IAiUsageRepository usage)
    {
        _limits = limits;
        _usage = usage;
        _keys = keys;
        _protector = protector;
        _store = store;
        _gateways = gateways;
        _mailSettings = mailSettings;
        _resume = resume;
        _catalog = catalog;
    }

    /// <summary>Keys plus the key assigned to Mail Check and to each resume profile, with a status for each.</summary>
    public async Task<AiApiKeyBoardDto> GetBoardAsync(Guid userId, CancellationToken cancellationToken)
    {
        var keys = await ListAsync(userId, cancellationToken);
        var byId = keys.ToDictionary(key => key.Id);
        var mail = await _mailSettings.GetByUserIdAsync(userId, cancellationToken);
        var mailModel = mail is null ? null
            : mail.HasApiKey && byId.TryGetValue(mail.ApiKeyId!.Value, out var mailKey)
                ? ModelFor(mailKey.Provider == "anthropic" ? mail.AnthropicModel : mail.Model, mailKey.Provider)
                : null;
        var mailCheck = Assignment("Mail Check", null, mail?.ApiKeyId, byId, mailModel);

        var profiles = await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken);
        var settings = (await _resume.ListProfileSettingsByUserIdAsync(userId, cancellationToken))
            .ToDictionary(item => item.ProfileId);
        var resumeProfiles = profiles
            .Select(profile =>
            {
                settings.TryGetValue(profile.Id, out var profileSettings);
                var apiKeyId = profileSettings?.ApiKeyId;
                if (apiKeyId is not { } id || !byId.TryGetValue(id, out var key))
                {
                    return Assignment(profile.Title, profile.Id, apiKeyId, byId, null);
                }

                var saved = profileSettings!.Model.Trim();
                var isDefault = saved.Length == 0
                    || AiModelDefaults.IsClaudeModel(saved) != (key.Provider == "anthropic");
                var defaultModel = AiModelDefaults.CostEffective(ProviderOf(key.Provider));
                return Assignment(profile.Title, profile.Id, apiKeyId, byId, isDefault ? defaultModel : saved) with
                {
                    ModelIsDefault = isDefault,
                    DefaultModel = defaultModel,
                };
            })
            .ToArray();
        return new AiApiKeyBoardDto(keys, mailCheck, resumeProfiles);
    }

    public async Task<AiApiKeyBoardDto> AssignMailCheckAsync(
        Guid userId,
        AiKeyAssignRequest request,
        CancellationToken cancellationToken)
    {
        var settings = await _mailSettings.GetByUserIdAsync(userId, cancellationToken);
        if (settings is null)
        {
            settings = MailCheckSettings.Create(userId);
            await _mailSettings.AddAsync(settings, cancellationToken);
        }

        if (request.ApiKeyId is { } id)
        {
            var key = await RequireAsync(userId, id, cancellationToken);
            settings.SelectApiKey(key.Id, key.Provider);
            if (!string.IsNullOrWhiteSpace(request.Model))
            {
                var model = AiModelDefaults.ValidateModel(request.Model, key.Provider);
                if (key.Provider == AiProvider.Anthropic)
                {
                    settings.SetAnthropicModel(model);
                }
                else
                {
                    settings.SetModel(model);
                }
            }
        }
        else
        {
            settings.SelectApiKey(null, settings.Provider);
        }

        await _mailSettings.SaveChangesAsync(cancellationToken);
        return await GetBoardAsync(userId, cancellationToken);
    }

    public async Task<AiApiKeyBoardDto> AssignResumeProfileAsync(
        Guid userId,
        Guid profileId,
        AiKeyAssignRequest request,
        CancellationToken cancellationToken)
    {
        var profile = await _catalog.GetByIdAsync(userId, profileId, cancellationToken);
        if (profile is null || profile.Kind != JobCatalogKind.Profile)
        {
            throw new NotFoundException("Profile was not found.");
        }

        var settings = await _resume.GetProfileSettingsAsync(profileId, cancellationToken);
        if (settings is null)
        {
            settings = JobProfileResumeSettings.Create(profileId);
            await _resume.AddProfileSettingsAsync(settings, cancellationToken);
        }

        var model = settings.Model;
        if (request.ApiKeyId is { } id)
        {
            var key = await RequireAsync(userId, id, cancellationToken);
            if (request.Model is not null)
            {
                model = AiModelDefaults.ValidateModel(request.Model, key.Provider);
            }
            else if (model.Length > 0 && AiModelDefaults.IsClaudeModel(model) != (key.Provider == AiProvider.Anthropic))
            {
                // The saved model belongs to the other provider; fall back to the new key's default model.
                model = string.Empty;
            }
        }

        settings.SetGeneration(settings.Method, request.ApiKeyId, model);
        await _resume.SaveChangesAsync(cancellationToken);
        return await GetBoardAsync(userId, cancellationToken);
    }

    private static AiProvider ProviderOf(string providerSlug) =>
        providerSlug == "anthropic" ? AiProvider.Anthropic : AiProvider.OpenAi;

    private static string ModelFor(string saved, string providerSlug)
    {
        var provider = ProviderOf(providerSlug);
        var trimmed = saved.Trim();
        return trimmed.Length > 0 && AiModelDefaults.IsClaudeModel(trimmed) == (provider == AiProvider.Anthropic)
            ? trimmed
            : AiModelDefaults.CostEffective(provider);
    }

    private static AiKeyAssignmentDto Assignment(
        string feature,
        Guid? profileId,
        Guid? apiKeyId,
        IReadOnlyDictionary<Guid, AiApiKeyDto> keys,
        string? model)
    {
        if (apiKeyId is not { } id || !keys.TryGetValue(id, out var key))
        {
            return new AiKeyAssignmentDto(feature, profileId, null, "unassigned", "No API key assigned.", null);
        }

        return key.Warning is null
            ? new AiKeyAssignmentDto(feature, profileId, id, "ready", null, model)
            : new AiKeyAssignmentDto(feature, profileId, id, "problem", key.Warning, model);
    }

    public async Task<IReadOnlyList<AiApiKeyDto>> ListAsync(Guid userId, CancellationToken cancellationToken)
    {
        var keys = await _keys.ListAsync(userId, cancellationToken);
        var usages = (await _keys.ListUsagesAsync(userId, cancellationToken))
            .ToLookup(usage => usage.ApiKeyId);
        var (dayStart, zone) = await _limits.TodayAsync(userId, cancellationToken);
        var spent = await _usage.SpendByKeySinceAsync(userId, dayStart, cancellationToken);
        return keys
            .Select(key => WithSpend(
                ToDto(key, usages[key.Id].Select(usage => usage.Feature).ToArray()),
                spent.GetValueOrDefault(key.Id),
                zone))
            .ToArray();
    }

    public async Task<AiApiKeyDto> CreateAsync(Guid userId, AiApiKeyCreateRequest request, CancellationToken cancellationToken)
    {
        var name = await ValidateNameAsync(userId, request.Name, null, cancellationToken);
        var provider = ParseProvider(request.Provider);
        var secret = ValidateSecret(provider, request.Key);
        var key = AiApiKey.Create(userId, name, provider, _protector.Protect(secret));
        await _keys.AddAsync(key, cancellationToken);
        await _keys.SaveChangesAsync(cancellationToken);
        return ToDto(key, []);
    }

    public async Task<AiApiKeyDto> UpdateAsync(
        Guid userId,
        Guid id,
        AiApiKeyUpdateRequest request,
        CancellationToken cancellationToken)
    {
        var key = await RequireAsync(userId, id, cancellationToken);
        if (request.Name is not null)
        {
            key.Rename(await ValidateNameAsync(userId, request.Name, id, cancellationToken));
        }

        if (!string.IsNullOrWhiteSpace(request.Key))
        {
            var provider = request.Provider is null ? key.Provider : ParseProvider(request.Provider);
            var usedBy = await UsedByAsync(userId, id, cancellationToken);
            if (provider != key.Provider && usedBy.Count > 0)
            {
                throw new ValidationFailedException(
                    $"This key is used by {string.Join(", ", usedBy)}. Add a new key for the other provider instead of changing its type.");
            }

            key.ReplaceKey(provider, _protector.Protect(ValidateSecret(provider, request.Key)));
        }
        else if (request.Provider is not null && ParseProvider(request.Provider) != key.Provider)
        {
            throw new ValidationFailedException("Paste the new key to change the key type.");
        }

        if (request.DailyLimitEnabled is { } limitEnabled)
        {
            var usd = decimal.Round(request.DailyLimitUsd ?? key.DailyLimitUsd, 2);
            if (limitEnabled && (usd <= 0 || usd > 100_000))
            {
                throw new ValidationFailedException("Enter a daily limit between $0.01 and $100,000.");
            }

            key.SetDailyLimit(limitEnabled, usd < 0 ? 0 : usd);
        }

        await _keys.SaveChangesAsync(cancellationToken);
        var (dayStart, zone) = await _limits.TodayAsync(userId, cancellationToken);
        var spent = (await _usage.SpendByKeySinceAsync(userId, dayStart, cancellationToken)).GetValueOrDefault(key.Id);
        return WithSpend(ToDto(key, await UsedByAsync(userId, id, cancellationToken)), spent, zone);
    }

    private static AiApiKeyDto WithSpend(AiApiKeyDto dto, decimal spent, string zone) => dto with
    {
        SpentTodayUsd = spent,
        LimitReached = dto.DailyLimitEnabled && spent >= dto.DailyLimitUsd,
        TimeZone = zone,
    };

    /// <summary>Deletes a key. Features that used it fall back to "no key chosen" (database sets the reference to null).</summary>
    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var key = await RequireAsync(userId, id, cancellationToken);
        _keys.Remove(key);
        await _keys.SaveChangesAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AiApiKeyOptionDto>> ListOptionsAsync(Guid userId, CancellationToken cancellationToken)
    {
        return (await _store.ListOptionsAsync(userId, cancellationToken))
            .Select(option => new AiApiKeyOptionDto(option.Id, option.Name, AiModelDefaults.Slug(option.Provider)))
            .ToArray();
    }

    /// <summary>Lists the models the key can use. Doubles as the "Test" action: a bad key fails here.</summary>
    public async Task<AiModelsDto> ListModelsAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var key = await _store.ResolveAsync(userId, id, cancellationToken);
        var gateway = _gateways.FirstOrDefault(item => item.Provider == key.Provider)
            ?? throw new InvalidOperationException($"No gateway for {key.Provider}.");
        var listed = await gateway.ListModelsAsync(key.Secret, cancellationToken);
        return new AiModelsDto(listed
            .Select(item =>
            {
                var price = OpenAiTokenPricing.PriceFor(item.Id);
                return new AiModelDto(
                    item.Id,
                    AiModelDefaults.Recommended.Contains(item.Id),
                    price?.InputPerMillion,
                    price?.OutputPerMillion,
                    price?.Note);
            })
            .OrderByDescending(item => item.Recommended)
            .ThenBy(item => item.Id, StringComparer.OrdinalIgnoreCase)
            .ToArray());
    }

    private AiApiKeyDto ToDto(AiApiKey key, IReadOnlyList<string> usedBy)
    {
        string hint;
        string? warning;
        try
        {
            var secret = _protector.Unprotect(key.KeyProtected);
            hint = AiKeySecrets.Hint(secret);
            warning = AiKeySecrets.MismatchReason(key.Provider, secret);
        }
        catch (Exception)
        {
            hint = "…";
            warning = "The saved key could not be decrypted. Paste it again.";
        }

        return new AiApiKeyDto(
            key.Id,
            key.Name,
            AiModelDefaults.Slug(key.Provider),
            hint,
            warning is null ? null : char.ToUpperInvariant(warning[0]) + warning[1..],
            usedBy,
            key.CreatedAt,
            key.UpdatedAt,
            key.DailyLimitEnabled,
            key.DailyLimitUsd);
    }

    private async Task<IReadOnlyList<string>> UsedByAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return (await _keys.ListUsagesAsync(userId, cancellationToken))
            .Where(usage => usage.ApiKeyId == id)
            .Select(usage => usage.Feature)
            .ToArray();
    }

    private async Task<AiApiKey> RequireAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        return await _keys.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("API key was not found.");
    }

    private async Task<string> ValidateNameAsync(Guid userId, string? raw, Guid? excludeId, CancellationToken cancellationToken)
    {
        var name = raw?.Trim() ?? string.Empty;
        if (name.Length is 0 or > AiApiKey.MaxNameLength)
        {
            throw new ValidationFailedException($"Name must be between 1 and {AiApiKey.MaxNameLength} characters.");
        }

        if (await _keys.NameExistsAsync(userId, name, excludeId, cancellationToken))
        {
            throw new ValidationFailedException("You already have a key with this name.");
        }

        return name;
    }

    private static AiProvider ParseProvider(string? raw)
    {
        return AiModelDefaults.ParseSlug(raw)
            ?? throw new ValidationFailedException("Choose Claude or OpenAI as the key type.");
    }

    private static string ValidateSecret(AiProvider provider, string? raw)
    {
        var secret = raw?.Trim() ?? string.Empty;
        if (secret.Length < 20 || secret.Length > 512 || secret.Any(char.IsWhiteSpace))
        {
            throw new ValidationFailedException("Paste the full API key.");
        }

        var mismatch = AiKeySecrets.MismatchReason(provider, secret);
        if (mismatch is not null)
        {
            throw new ValidationFailedException(char.ToUpperInvariant(mismatch[0]) + mismatch[1..]);
        }

        return secret;
    }
}
