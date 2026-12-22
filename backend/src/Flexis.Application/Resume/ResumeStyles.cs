namespace Flexis.Application.Resume;

/// <summary>Resume styles for the Generic method. Ids are stable: they are stored per profile and written to job-master.</summary>
public static class ResumeStyles
{
    public const int DefaultStyleId = 1;

    public static readonly IReadOnlyList<ResumeStyleInfo> All =
    [
        new(1, "classic", "Classic", "Left-aligned sans, uppercase section headings, dot bullets."),
        new(2, "centered", "Centered", "Centered header, blue uppercase headings with a rule, dates on the right."),
        new(3, "blue-accent", "Blue accent", "Blue name and underlined headings, dates on the right."),
        new(4, "coral", "Coral", "Labeled contact block, shaded coral heading bars, check bullets."),
        new(5, "bold-caps", "Bold caps", "Uppercase centered name, black bar headings, check bullets."),
        new(6, "navy-banner", "Navy banner", "Navy header banner, shaded summary, diamond bullets."),
        new(7, "serif-classic", "Serif classic", "Centered serif layout, ruled uppercase headings, check bullets."),
        new(8, "periwinkle", "Periwinkle", "Light blue contact and heading bars, star bullets."),
        new(9, "teal-line", "Teal line", "Teal top rule, small-caps title, boxed contact line."),
        new(10, "ivory-serif", "Ivory serif", "Shaded serif header, ivory summary box, navy bar headings."),
        new(11, "green", "Green", "Green name and headings, spacious layout, company and location line."),
        new(12, "indigo", "Indigo", "Centered indigo serif name, company first with italic role line.")
    ];

    public static bool IsValid(int styleId) => All.Any(style => style.Id == styleId);

    public static ResumeStyleInfo Get(int styleId) =>
        All.FirstOrDefault(style => style.Id == styleId) ?? All[0];
}
