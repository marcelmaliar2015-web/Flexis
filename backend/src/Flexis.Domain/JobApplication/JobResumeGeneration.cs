using Flexis.Domain.Ai;

namespace Flexis.Domain.JobApplication;

/// <summary>One resume generation attempt for one listing on a profile main tab.</summary>
public sealed class JobResumeGeneration
{
    private JobResumeGeneration()
    {
        ListingKey = string.Empty;
        CompanyName = string.Empty;
        Position = string.Empty;
        Link = string.Empty;
        Model = string.Empty;
        DriveFileId = string.Empty;
        Url = string.Empty;
        Error = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid ProfileId { get; private set; }

    public Guid RunId { get; private set; }

    /// <summary>Normalized company, position, and link (same key the pipeline uses).</summary>
    public string ListingKey { get; private set; }

    public string CompanyName { get; private set; }

    public string Position { get; private set; }

    public string Link { get; private set; }

    public ResumeGenerationMethod Method { get; private set; }

    public AiProvider Provider { get; private set; }

    public string Model { get; private set; }

    public int StyleId { get; private set; }

    public bool Succeeded { get; private set; }

    public string DriveFileId { get; private set; }

    public string Url { get; private set; }

    public string Error { get; private set; }

    public int PromptTokens { get; private set; }

    public int CompletionTokens { get; private set; }

    public decimal EstimatedCostUsd { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public static JobResumeGeneration Create(
        Guid userId,
        Guid profileId,
        Guid runId,
        string listingKey,
        string companyName,
        string position,
        string link,
        ResumeGenerationMethod method,
        AiProvider provider,
        string model,
        int styleId)
    {
        return new JobResumeGeneration
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            ProfileId = profileId,
            RunId = runId,
            ListingKey = Truncate(listingKey, 2048),
            CompanyName = Truncate(companyName, 300),
            Position = Truncate(position, 300),
            Link = Truncate(link, 2048),
            Method = method,
            Provider = provider,
            Model = Truncate(model, 128),
            StyleId = styleId,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    /// <summary>True when the prompt and reply were saved (see <see cref="JobResumeGenerationPrompt"/>).</summary>
    public bool HasPrompt { get; private set; }

    public void MarkPromptSaved()
    {
        HasPrompt = true;
    }

    public void RecordUsage(int promptTokens, int completionTokens, decimal estimatedCostUsd)
    {
        PromptTokens += promptTokens;
        CompletionTokens += completionTokens;
        EstimatedCostUsd += estimatedCostUsd;
    }

    /// <param name="warning">Optional note kept in <see cref="Error"/> (for example the file could not be shared publicly).</param>
    public void Succeed(string driveFileId, string url, string? warning = null)
    {
        Succeeded = true;
        DriveFileId = driveFileId;
        Url = Truncate(url, 2048);
        Error = Truncate(warning ?? string.Empty, 1000);
    }

    public void Fail(string error)
    {
        Succeeded = false;
        Error = Truncate(error, 1000);
    }

    private static string Truncate(string value, int max) => value.Length > max ? value[..max] : value;
}
