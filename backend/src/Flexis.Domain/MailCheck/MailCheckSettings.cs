using Flexis.Domain.Ai;

namespace Flexis.Domain.MailCheck;

public sealed class MailCheckSettings
{
    public const string DefaultModel = "gpt-4.1-mini";

    public const string DefaultAnthropicModel = "claude-opus-5-5";

    public const string DefaultLabelActionsJson =
        "{\"rejected\":\"trash\",\"applied\":\"keep\",\"schedule\":\"pin\",\"scheduled\":\"pin\",\"assessment\":\"pin\",\"availability\":\"pin\",\"ai_interview\":\"pin\",\"code\":\"pin\",\"success\":\"pin\",\"need_action\":\"keep\",\"other\":\"keep\",\"less_important\":\"trash\"}";

    public const string DefaultNeedActionLabelsJson =
        "[\"schedule\",\"assessment\",\"availability\",\"ai_interview\",\"code\",\"need_action\"]";

    private MailCheckSettings()
    {
        Model = DefaultModel;
        AnthropicModel = DefaultAnthropicModel;
        LastError = string.Empty;
        ClassifierPrompt = string.Empty;
        LabelActionsJson = MailCheckSettings.DefaultLabelActionsJson;
        NeedActionLabelsJson = MailCheckSettings.DefaultNeedActionLabelsJson;
        PinDeleteAfterJson = "{}";
        AutoCheckEnabled = true;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    /// <summary>Saved API key (Settings → API keys) used to classify mail. Null when none is chosen.</summary>
    public Guid? ApiKeyId { get; private set; }

    public string Model { get; private set; }

    public AiProvider Provider { get; private set; }


    public string AnthropicModel { get; private set; }

    public string ClassifierPrompt { get; private set; }

    public string LabelActionsJson { get; private set; }

    public string NeedActionLabelsJson { get; private set; }

    /// <summary>Label slug → seconds. A mail with a Pin label is deleted once it is older than this. Absent = never.</summary>
    public string PinDeleteAfterJson { get; private set; }

    public bool AutoCheckEnabled { get; private set; }

    public DateTimeOffset? LastRunAt { get; private set; }

    public string LastError { get; private set; }

    public int LastLabeled { get; private set; }

    public int LastTrashed { get; private set; }

    public int LastSkipped { get; private set; }

    public int LastProcessed { get; private set; }

    public int LastErrors { get; private set; }

    public bool LastHasMore { get; private set; }

    public int TotalLabeled { get; private set; }

    public int TotalTrashed { get; private set; }

    public static MailCheckSettings Create(Guid userId)
    {
        return new MailCheckSettings
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Model = DefaultModel,
            AnthropicModel = DefaultAnthropicModel,
            Provider = AiProvider.OpenAi,
            LastError = string.Empty,
            LabelActionsJson = DefaultLabelActionsJson,
            NeedActionLabelsJson = DefaultNeedActionLabelsJson,
            PinDeleteAfterJson = "{}",
            AutoCheckEnabled = true
        };
    }

    /// <summary>True when the active provider has a saved key.</summary>
    public bool HasApiKey => ApiKeyId.HasValue;

    /// <summary>Model for the chosen key's provider.</summary>
    public string ActiveModel => Provider == AiProvider.Anthropic ? AnthropicModel : Model;

    /// <summary>Chooses the API key. <paramref name="provider"/> is the key's provider and picks which model applies.</summary>
    public void SelectApiKey(Guid? apiKeyId, AiProvider provider)
    {
        ApiKeyId = apiKeyId;
        Provider = provider;
    }

    public void SetAnthropicModel(string model)
    {
        AnthropicModel = model;
    }

    public void SetModel(string model)
    {
        Model = model;
    }

    public void SetClassifierPrompt(string prompt)
    {
        ClassifierPrompt = prompt;
    }

    public void SetLabelActionsJson(string json)
    {
        LabelActionsJson = json;
    }

    public void SetPinDeleteAfterJson(string json)
    {
        PinDeleteAfterJson = json;
    }

    public void SetNeedActionLabelsJson(string json)
    {
        NeedActionLabelsJson = json;
    }

    public void SetAutoCheckEnabled(bool enabled)
    {
        AutoCheckEnabled = enabled;
    }

    public void RecordRun(
        int labeled,
        int trashed,
        int skipped,
        int processed,
        int errors,
        bool hasMore,
        string error)
    {
        LastRunAt = DateTimeOffset.UtcNow;
        LastLabeled = labeled;
        LastTrashed = trashed;
        LastSkipped = skipped;
        LastProcessed = processed;
        LastErrors = errors;
        LastHasMore = hasMore;
        LastError = error.Length > 500 ? error[..500] : error;
        TotalLabeled += labeled;
        TotalTrashed += trashed;
    }
}
