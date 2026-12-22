namespace Flexis.Application.Resume;

/// <summary>
/// Resume content in the ResumeForge JSON shape (meta, basics, experience, skills, education,
/// certifications, languages). Dates stay as the model wrote them (ISO 8601: YYYY-MM-DD, YYYY-MM, YYYY, or "Present").
/// </summary>
public sealed record ResumeDocument(
    ResumeMeta Meta,
    ResumeBasics Basics,
    IReadOnlyList<ResumeExperience> Experience,
    IReadOnlyList<ResumeSkillGroup> Skills,
    IReadOnlyList<ResumeEducation> Education,
    IReadOnlyList<ResumeCertification> Certifications,
    IReadOnlyList<ResumeLanguage> Languages);

public sealed record ResumeMeta(string TargetCompany, string Role);

public sealed record ResumeBasics(
    string FullName,
    string Headline,
    string Email,
    string Phone,
    string Linkedin,
    string Location,
    string Summary);

public sealed record ResumeExperience(
    string Company,
    string Position,
    string Location,
    string StartDate,
    string EndDate,
    bool IsCurrent,
    IReadOnlyList<string> Highlights);

public sealed record ResumeSkillGroup(string Category, IReadOnlyList<string> Items);

public sealed record ResumeEducation(
    string Institution,
    string Degree,
    string FieldOfStudy,
    string StartDate,
    string EndDate);

public sealed record ResumeCertification(string Name, string Issuer, string Date);

public sealed record ResumeLanguage(string Language, string Proficiency);

public sealed record ResumeStyleInfo(int Id, string Key, string Name, string Description);

/// <summary>Renders a resume to PDF bytes in one of <see cref="ResumeStyles.All"/>.</summary>
public interface IResumePdfRenderer
{
    byte[] Render(ResumeDocument document, int styleId);

    /// <summary>Page 1 of the resume as a PNG (about 935 px wide), for style previews.</summary>
    byte[] RenderPreviewPng(ResumeDocument document, int styleId);
}
