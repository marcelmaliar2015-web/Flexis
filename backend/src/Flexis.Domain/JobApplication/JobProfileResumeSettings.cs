namespace Flexis.Domain.JobApplication;

public sealed class JobProfileResumeSettings
{
    private JobProfileResumeSettings()
    {
        Prompt = string.Empty;
        CareerPrompt = string.Empty;
        TwoStepResumePrompt = string.Empty;
        Owner = string.Empty;
        Model = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid ProfileId { get; private set; }

    /// <summary>How resumes are generated for this profile.</summary>
    public ResumeGenerationMethod Method { get; private set; }

    /// <summary>Generic method: the profile prompt (candidate details and instructions).</summary>
    public string Prompt { get; private set; }

    /// <summary>Two step method, step 1: prompt with {${JD}$} that returns the career list JSON.</summary>
    public string CareerPrompt { get; private set; }

    /// <summary>Two step method, step 2: prompt with {${JD}$} and {${Career}$} that returns resume JSON.</summary>
    public string TwoStepResumePrompt { get; private set; }

    /// <summary>Resume style id (see ResumeStyles), used by every method.</summary>
    public int? ResumeStyle { get; private set; }

    public string Owner { get; private set; }

    /// <summary>Saved API key (Settings → API keys) used for generation. Null means automatic: the first Claude key, else the first OpenAI key.</summary>
    public Guid? ApiKeyId { get; private set; }

    /// <summary>Model id for the key's provider. Empty means that provider's cost-effective default.</summary>
    public string Model { get; private set; }

    public static JobProfileResumeSettings Create(Guid profileId)
    {
        return new JobProfileResumeSettings
        {
            Id = Guid.NewGuid(),
            ProfileId = profileId,
            Method = ResumeGenerationMethod.Generic
        };
    }

    public void Update(string prompt, int? resumeStyle, string owner)
    {
        Prompt = prompt;
        ResumeStyle = resumeStyle;
        Owner = owner;
    }

    public void SetTwoStepPrompts(string careerPrompt, string resumePrompt)
    {
        CareerPrompt = careerPrompt;
        TwoStepResumePrompt = resumePrompt;
    }

    /// <summary>Resume prompt of the selected method (the final step for Two step).</summary>
    public string ActiveResumePrompt => Method == ResumeGenerationMethod.TwoStep ? TwoStepResumePrompt : Prompt;

    public void SetGeneration(ResumeGenerationMethod method, Guid? apiKeyId, string model)
    {
        Method = method;
        ApiKeyId = apiKeyId;
        Model = model;
    }

    public bool HasResumeConfig()
    {
        return !string.IsNullOrWhiteSpace(Prompt)
            || !string.IsNullOrWhiteSpace(CareerPrompt)
            || !string.IsNullOrWhiteSpace(TwoStepResumePrompt)
            || ResumeStyle.HasValue
            || !string.IsNullOrWhiteSpace(Owner);
    }
}
