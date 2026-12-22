namespace Flexis.Domain.JobApplication;

/// <summary>
/// The exact request sent to the AI for one resume generation attempt, and the raw reply. Kept apart from
/// <see cref="JobResumeGeneration"/> so listing pages do not load the large texts. Also saved as a private
/// text file next to the PDF in Drive.
/// </summary>
public sealed class JobResumeGenerationPrompt
{
    private JobResumeGenerationPrompt()
    {
        SystemPrompt = string.Empty;
        UserPrompt = string.Empty;
        Response = string.Empty;
        CareerPrompt = string.Empty;
        CareerResponse = string.Empty;
        CareerText = string.Empty;
        DriveFileId = string.Empty;
        DriveUrl = string.Empty;
    }

    /// <summary>Same as the generation id (one-to-one).</summary>
    public Guid GenerationId { get; private set; }

    public string SystemPrompt { get; private set; }

    public string UserPrompt { get; private set; }

    /// <summary>Raw model reply; empty when the call failed before a reply.</summary>
    public string Response { get; private set; }

    /// <summary>Two step method: step 1 prompt sent (JD filled in); empty for Generic.</summary>
    public string CareerPrompt { get; private set; }

    /// <summary>Two step method: raw step 1 reply (career JSON).</summary>
    public string CareerResponse { get; private set; }

    /// <summary>Two step method: the career as text, put in place of {${Career}$} in the step 2 prompt.</summary>
    public string CareerText { get; private set; }

    /// <summary>Private Drive text file with the prompt and reply; empty when not uploaded.</summary>
    public string DriveFileId { get; private set; }

    public string DriveUrl { get; private set; }

    public static JobResumeGenerationPrompt Create(Guid generationId, string systemPrompt, string userPrompt)
    {
        return new JobResumeGenerationPrompt
        {
            GenerationId = generationId,
            SystemPrompt = systemPrompt,
            UserPrompt = userPrompt
        };
    }

    /// <summary>Starts a two step attempt: only step 1 is known until the career is parsed.</summary>
    public static JobResumeGenerationPrompt CreateCareerStep(Guid generationId, string systemPrompt, string careerPrompt)
    {
        return new JobResumeGenerationPrompt
        {
            GenerationId = generationId,
            SystemPrompt = systemPrompt,
            CareerPrompt = careerPrompt
        };
    }

    public void RecordCareer(string response, string careerText)
    {
        CareerResponse = response;
        CareerText = careerText;
    }

    /// <summary>Step 2 (resume) request of a two step attempt.</summary>
    public void RecordResumeRequest(string systemPrompt, string userPrompt)
    {
        SystemPrompt = systemPrompt;
        UserPrompt = userPrompt;
    }

    public void RecordResponse(string response)
    {
        Response = response;
    }

    public void RecordFile(string driveFileId, string driveUrl)
    {
        DriveFileId = driveFileId;
        DriveUrl = driveUrl;
    }
}
