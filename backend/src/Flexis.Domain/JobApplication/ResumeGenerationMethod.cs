namespace Flexis.Domain.JobApplication;

public enum ResumeGenerationMethod
{
    /// <summary>One prompt per profile plus a resume style; the model returns resume JSON that Flexis renders to PDF.</summary>
    Generic = 0,

    /// <summary>
    /// Step 1 prompt writes a career list (JSON) for the job description; step 2 prompt gets the JD and that career
    /// as text and returns resume JSON, rendered like Generic.
    /// </summary>
    TwoStep = 1
}
