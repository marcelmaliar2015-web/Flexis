namespace Flexis.Domain.Assistant;

/// <summary>How long the assistant's answers are (ADR 062, Settings → AI assistant).</summary>
public enum AssistantAnswerStyle
{
    Concise = 0,
    Detailed = 1
}

/// <summary>
/// Per-group settings of the floating assistant's Ask AI tab (ADR 062). One row per group; the assistant is off
/// until an Admin (Integrations Edit) turns it on and picks one of the group's AI keys.
/// </summary>
public sealed class AssistantGroupSettings
{
    public const int MinMaxResults = 5;
    public const int MaxMaxResults = 20;
    public const int DefaultMaxResults = 10;
    public const int MaxModelLength = 128;

    private AssistantGroupSettings()
    {
        Model = string.Empty;
    }

    /// <summary>The group (stored like every work table's owner id).</summary>
    public Guid GroupId { get; private set; }

    public bool Enabled { get; private set; }

    /// <summary>One of the group's AI keys; the provider follows the key.</summary>
    public Guid? ApiKeyId { get; private set; }

    /// <summary>Model id; empty means the provider's default assistant model.</summary>
    public string Model { get; private set; }

    public AssistantAnswerStyle AnswerStyle { get; private set; }

    /// <summary>Most job cards one answer may show (5–20).</summary>
    public int MaxResults { get; private set; }

    /// <summary>Questions one member may ask per day (group time zone); null means no limit.</summary>
    public int? DailyMessageLimit { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public Guid? UpdatedByUserId { get; private set; }

    public static AssistantGroupSettings CreateDefault(Guid groupId) => new()
    {
        GroupId = groupId,
        Enabled = false,
        ApiKeyId = null,
        Model = string.Empty,
        AnswerStyle = AssistantAnswerStyle.Concise,
        MaxResults = DefaultMaxResults,
        DailyMessageLimit = null,
        UpdatedAt = DateTimeOffset.UnixEpoch
    };

    public void Update(
        bool enabled,
        Guid? apiKeyId,
        string model,
        AssistantAnswerStyle answerStyle,
        int maxResults,
        int? dailyMessageLimit,
        Guid updatedBy,
        DateTimeOffset now)
    {
        Enabled = enabled;
        ApiKeyId = apiKeyId;
        Model = model.Trim();
        AnswerStyle = answerStyle;
        MaxResults = Math.Clamp(maxResults, MinMaxResults, MaxMaxResults);
        DailyMessageLimit = dailyMessageLimit is > 0 ? dailyMessageLimit : null;
        UpdatedByUserId = updatedBy;
        UpdatedAt = now;
    }

    /// <summary>Called when the chosen key is deleted.</summary>
    public void ClearKey(DateTimeOffset now)
    {
        ApiKeyId = null;
        UpdatedAt = now;
    }
}
