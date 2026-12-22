namespace Flexis.Domain.Ai;

/// <summary>
/// One AI request (or, for imported history, one hourly or per-resume total) with its tokens and estimated cost.
/// Snapshots the key name and profile name so history still reads well after a key or profile is renamed or deleted.
/// </summary>
public sealed class AiUsageEvent
{
    public const int MaxSubjectLength = 300;

    private AiUsageEvent()
    {
        ApiKeyName = string.Empty;
        Provider = string.Empty;
        Model = string.Empty;
        Feature = string.Empty;
        Purpose = string.Empty;
        ProfileName = string.Empty;
        Subject = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public DateTimeOffset OccurredAt { get; private set; }

    public Guid? ApiKeyId { get; private set; }

    public string ApiKeyName { get; private set; }

    /// <summary><c>anthropic</c> or <c>openai</c>.</summary>
    public string Provider { get; private set; }

    public string Model { get; private set; }

    /// <summary><c>mail-check</c> or <c>resume</c>.</summary>
    public string Feature { get; private set; }

    /// <summary>What the request was for, e.g. "Classify mail" or "Resume: step 1 (career)".</summary>
    public string Purpose { get; private set; }

    public Guid? ProfileId { get; private set; }

    public string ProfileName { get; private set; }

    /// <summary>What it was about: "Company · Position" for resumes, "mailbox · subject" for mail.</summary>
    public string Subject { get; private set; }

    /// <summary>Requests this row stands for (1, except imported totals).</summary>
    public int Calls { get; private set; }

    public int InputTokens { get; private set; }

    public int OutputTokens { get; private set; }

    public decimal CostUsd { get; private set; }

    /// <summary>True for history imported from before per-request tracking.</summary>
    public bool Imported { get; private set; }

    public static AiUsageEvent Create(
        Guid userId,
        DateTimeOffset occurredAt,
        Guid? apiKeyId,
        string apiKeyName,
        string provider,
        string model,
        string feature,
        string purpose,
        Guid? profileId,
        string profileName,
        string subject,
        int inputTokens,
        int outputTokens,
        decimal costUsd)
    {
        var trimmed = (subject ?? string.Empty).Trim();
        return new AiUsageEvent
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            OccurredAt = occurredAt,
            ApiKeyId = apiKeyId,
            ApiKeyName = apiKeyName ?? string.Empty,
            Provider = provider ?? string.Empty,
            Model = model ?? string.Empty,
            Feature = feature,
            Purpose = purpose,
            ProfileId = profileId,
            ProfileName = profileName ?? string.Empty,
            Subject = trimmed.Length <= MaxSubjectLength ? trimmed : trimmed[..MaxSubjectLength],
            Calls = 1,
            InputTokens = Math.Max(0, inputTokens),
            OutputTokens = Math.Max(0, outputTokens),
            CostUsd = Math.Max(0, costUsd),
        };
    }
}
