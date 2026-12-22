namespace Flexis.Infrastructure.Resume;

internal enum ResumeSection
{
    Summary,
    Skills,
    Experience,
    Education,
    Certifications,
    Languages
}

internal enum HeadingCase
{
    Upper,
    Title
}

internal enum DateFormat
{
    /// <summary>2024-09</summary>
    Iso,

    /// <summary>Sep 2024</summary>
    MonthYear
}

internal enum ExperienceLayout
{
    /// <summary>"Position sep Company" on one line; dates right-aligned or on their own line.</summary>
    PositionFirst,

    /// <summary>Position line with dates right, then "Company • Location" line (Style J).</summary>
    PositionThenCompanyLine,

    /// <summary>"Company | Location" bold, then italic "Position | dates" (Style K).</summary>
    CompanyFirst
}

internal enum ContactLayout
{
    /// <summary>One or two separated lines.</summary>
    Inline,

    /// <summary>"CONTACT" label bar with labeled rows (Style C).</summary>
    LabeledBlock,

    /// <summary>Right-aligned stacked lines beside the name (Style I).</summary>
    RightColumn
}

/// <summary>Visual parameters for one resume style. Colours are hex strings.</summary>
internal sealed record ResumeStylePreset
{
    public bool Serif { get; init; }

    public bool NameSerif { get; init; }

    public float BodySize { get; init; } = 10f;

    public float LineHeight { get; init; } = 1.22f;

    public bool Justify { get; init; }

    public string TextColor { get; init; } = "#1A1A1A";

    public string MutedColor { get; init; } = "#555555";

    // Header
    public float NameSize { get; init; } = 22f;

    public bool NameCentered { get; init; }

    public bool NameUpper { get; init; }

    public string NameColor { get; init; } = "#111111";

    public bool HeadlineItalic { get; init; }

    public bool HeadlineSmallCaps { get; init; }

    public bool HeadlineBold { get; init; }

    public string? HeadlineColor { get; init; }

    public ContactLayout Contact { get; init; } = ContactLayout.Inline;

    public string ContactSeparator { get; init; } = "  ·  ";

    public bool ContactIncludesLocation { get; init; } = true;

    public bool LocationFirstInContact { get; init; }

    public string? ContactBackground { get; init; }

    public string? ContactBorder { get; init; }

    public string? BannerBackground { get; init; }

    public string? HeaderBackground { get; init; }

    public string? HeaderLeftBar { get; init; }

    public string? TopRuleColor { get; init; }

    public string? RuleAfterHeaderColor { get; init; }

    public float RuleAfterHeaderWidth { get; init; } = 1f;

    // Summary
    public string? SummaryHeading { get; init; } = "Professional Summary";

    public string? SummaryBackground { get; init; }

    public string? SummaryLeftBar { get; init; }

    // Section headings
    public HeadingCase HeadingCase { get; init; } = HeadingCase.Upper;

    public float HeadingSize { get; init; } = 11f;

    public string HeadingColor { get; init; } = "#111111";

    public string? HeadingBackground { get; init; }

    public string? HeadingLeftBar { get; init; }

    public string? HeadingRuleColor { get; init; }

    public float HeadingRuleWidth { get; init; } = 0.75f;

    public string? HeadingGlyph { get; init; }

    public string? HeadingGlyphColor { get; init; }

    public string SkillsHeading { get; init; } = "Skills";

    public string ExperienceHeading { get; init; } = "Professional Experience";

    public IReadOnlyList<ResumeSection> Order { get; init; } =
    [
        ResumeSection.Summary,
        ResumeSection.Experience,
        ResumeSection.Skills,
        ResumeSection.Languages,
        ResumeSection.Education,
        ResumeSection.Certifications
    ];

    // Experience
    public ExperienceLayout ExperienceLayout { get; init; } = ExperienceLayout.PositionFirst;

    public string TitleSeparator { get; init; } = "  ·  ";

    public bool CompanyBold { get; init; }

    public string? CompanyColor { get; init; }

    public bool DatesRight { get; init; } = true;

    public bool DatesItalic { get; init; }

    public bool DatesBold { get; init; }

    public string? DatesColor { get; init; }

    public DateFormat DateFormat { get; init; } = DateFormat.MonthYear;

    public string DateConnector { get; init; } = " – ";

    /// <summary>When set, a current role reads "Since {start}" (Style C).</summary>
    public bool SinceForCurrent { get; init; }

    public string? DatesLabel { get; init; }

    public string? DatesLabelColor { get; init; }

    public string? JobDividerColor { get; init; }

    public bool ShowExperienceLocation { get; init; }

    // Bullets
    public string? BulletGlyph { get; init; } = "•";

    public string? BulletColor { get; init; }

    public float BulletSize { get; init; } = 10f;

    // Skills
    public bool SkillCategoryUpper { get; init; }

    public bool SkillCategorySmall { get; init; }

    public string? SkillCategoryColor { get; init; }

    public string SkillCategorySeparator { get; init; } = ": ";
}

internal static class ResumeStylePresets
{
    private static readonly IReadOnlyDictionary<int, ResumeStylePreset> Presets = new Dictionary<int, ResumeStylePreset>
    {
        // 1 Classic (ResumeForge Default)
        [1] = new()
        {
            DatesRight = false,
            DateFormat = DateFormat.Iso,
            MutedColor = "#444444",
            ContactSeparator = "   ·   "
        },

        // 2 Centered (Style A)
        [2] = new()
        {
            NameSize = 20f,
            NameCentered = true,
            HeadlineColor = "#666666",
            ContactSeparator = " | ",
            SummaryHeading = "Summary",
            ExperienceHeading = "Experience",
            HeadingColor = "#1F4E79",
            HeadingRuleColor = "#1F4E79",
            TitleSeparator = " | ",
            CompanyBold = true,
            DatesBold = true,
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 3 Blue accent (Style B)
        [3] = new()
        {
            NameColor = "#1F5C99",
            ContactSeparator = " | ",
            RuleAfterHeaderColor = "#D0D7E2",
            SummaryHeading = "Summary",
            ExperienceHeading = "Experience",
            HeadingCase = HeadingCase.Title,
            HeadingColor = "#1F5C99",
            HeadingRuleColor = "#1F5C99",
            HeadingRuleWidth = 1.2f,
            TitleSeparator = " - ",
            CompanyBold = true,
            DateFormat = DateFormat.Iso,
            DatesColor = "#555555"
        },

        // 4 Coral (Style C)
        [4] = new()
        {
            HeadlineBold = true,
            HeadlineSmallCaps = true,
            HeadlineColor = "#555555",
            Contact = ContactLayout.LabeledBlock,
            SummaryHeading = "Profile",
            SkillsHeading = "Core Skills",
            ExperienceHeading = "Experience",
            HeadingBackground = "#EBC3BB",
            HeadingRuleColor = "#C9705F",
            HeadingGlyph = "◇",
            HeadingGlyphColor = "#C9705F",
            HeadingColor = "#222222",
            TitleSeparator = "  at  ",
            CompanyBold = true,
            DatesRight = false,
            DatesItalic = true,
            DatesColor = "#777777",
            SinceForCurrent = true,
            DateConnector = " to ",
            DatesLabel = "TIMEFRAME",
            DatesLabelColor = "#C9705F",
            JobDividerColor = "#EBC3BB",
            BulletGlyph = "✓",
            BulletColor = "#C9705F",
            SkillCategoryUpper = true,
            SkillCategorySmall = true,
            SkillCategorySeparator = "   ",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Skills,
                ResumeSection.Experience,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 5 Bold caps (Style D)
        [5] = new()
        {
            NameSize = 20f,
            NameCentered = true,
            NameUpper = true,
            ContactSeparator = "  |  ",
            SummaryHeading = "Profile",
            ExperienceHeading = "Experience",
            HeadingLeftBar = "#111111",
            TitleSeparator = "  |  ",
            CompanyBold = true,
            DatesItalic = true,
            DateConnector = "  →  ",
            BulletGlyph = "✓",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 6 Navy banner (Style E)
        [6] = new()
        {
            NameSize = 20f,
            NameColor = "#FFFFFF",
            HeadlineColor = "#FFFFFF",
            BannerBackground = "#1F3A5F",
            SummaryHeading = null,
            SummaryBackground = "#E9F1F5",
            SkillsHeading = "Core Skills",
            ExperienceHeading = "Experience",
            HeadingColor = "#2E6E8E",
            HeadingRuleColor = "#B9CCD8",
            HeadingSize = 10f,
            DatesColor = "#666666",
            CompanyColor = "#666666",
            BulletGlyph = "◆",
            BulletColor = "#2E6E8E",
            BulletSize = 7f,
            SkillCategoryColor = "#444444",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Skills,
                ResumeSection.Experience,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 7 Serif classic (Style F)
        [7] = new()
        {
            Serif = true,
            NameSerif = true,
            BodySize = 10.5f,
            NameSize = 20f,
            NameCentered = true,
            HeadlineItalic = true,
            ContactSeparator = "  |  ",
            SummaryHeading = "Summary",
            ExperienceHeading = "Experience",
            HeadingRuleColor = "#111111",
            HeadingRuleWidth = 1f,
            TitleSeparator = " - ",
            CompanyBold = true,
            DatesItalic = true,
            DateFormat = DateFormat.Iso,
            BulletGlyph = "✓",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 8 Periwinkle (Style G)
        [8] = new()
        {
            NameSize = 18f,
            NameColor = "#1F2A5A",
            HeadlineColor = "#333333",
            ContactSeparator = "  •  ",
            ContactBackground = "#EEF2FB",
            SummaryHeading = null,
            SummaryLeftBar = "#9DB0E8",
            RuleAfterHeaderColor = "#9DB0E8",
            RuleAfterHeaderWidth = 2f,
            ExperienceHeading = "Experience",
            HeadingBackground = "#E3EAFB",
            HeadingColor = "#1F2A5A",
            HeadingSize = 10f,
            TitleSeparator = " | ",
            CompanyBold = true,
            DatesItalic = true,
            DateConnector = " to ",
            BulletGlyph = "✦",
            BulletColor = "#1F2A5A",
            TextColor = "#1F2A5A",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 9 Teal line (Style H)
        [9] = new()
        {
            TopRuleColor = "#1E7F8C",
            NameSize = 20f,
            NameColor = "#1A2433",
            HeadlineSmallCaps = true,
            HeadlineColor = "#555555",
            ContactSeparator = "  ◇  ",
            ContactBackground = "#E6F4F6",
            ContactBorder = "#A9D6DC",
            SummaryHeading = null,
            SummaryLeftBar = "#1E7F8C",
            RuleAfterHeaderColor = "#CCCCCC",
            ExperienceHeading = "Experience",
            HeadingLeftBar = "#1E7F8C",
            HeadingRuleColor = "#CCCCCC",
            HeadingSize = 10.5f,
            TitleSeparator = "  ǀ  ",
            CompanyBold = true,
            DatesItalic = true,
            DatesColor = "#666666",
            DateConnector = " to ",
            BulletGlyph = "◆",
            BulletColor = "#1E7F8C",
            BulletSize = 7f,
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 10 Ivory serif (Style I)
        [10] = new()
        {
            Serif = true,
            NameSerif = true,
            NameSize = 20f,
            NameColor = "#1F2F4F",
            HeadlineColor = "#555555",
            HeaderBackground = "#EEF1F6",
            HeaderLeftBar = "#1F2F4F",
            Contact = ContactLayout.RightColumn,
            ContactIncludesLocation = false,
            SummaryHeading = null,
            SummaryBackground = "#F5F0E6",
            SkillsHeading = "Core Skills",
            ExperienceHeading = "Experience",
            HeadingCase = HeadingCase.Title,
            HeadingLeftBar = "#1F2F4F",
            HeadingRuleColor = "#CCCCCC",
            HeadingSize = 12f,
            TitleSeparator = "  -  ",
            CompanyColor = "#666666",
            DatesColor = "#666666",
            BulletGlyph = "▸",
            BulletColor = "#1F2F4F",
            SkillCategoryUpper = true,
            SkillCategorySmall = true,
            SkillCategoryColor = "#1F2F4F",
            SkillCategorySeparator = " - ",
            Justify = true,
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Skills,
                ResumeSection.Experience,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 11 Green (Style J)
        [11] = new()
        {
            NameColor = "#0F6E5C",
            LineHeight = 1.3f,
            ContactSeparator = "  •  ",
            ContactBackground = "#EAF5F1",
            LocationFirstInContact = true,
            RuleAfterHeaderColor = "#0F6E5C",
            RuleAfterHeaderWidth = 1.5f,
            SummaryBackground = "#F4F6F5",
            ExperienceHeading = "Experience",
            HeadingColor = "#0F6E5C",
            HeadingRuleColor = "#DDDDDD",
            HeadingSize = 10.5f,
            ExperienceLayout = ExperienceLayout.PositionThenCompanyLine,
            CompanyBold = true,
            CompanyColor = "#0F6E5C",
            ShowExperienceLocation = true,
            DatesColor = "#666666",
            JobDividerColor = "#E2E2E2",
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Experience,
                ResumeSection.Skills,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        },

        // 12 Indigo (Style K)
        [12] = new()
        {
            NameSerif = true,
            NameSize = 24f,
            NameCentered = true,
            NameColor = "#2B2A6B",
            HeadlineColor = "#666666",
            ContactSeparator = " | ",
            LocationFirstInContact = true,
            SummaryHeading = "Summary",
            SkillsHeading = "Technical Skills",
            ExperienceHeading = "Professional Experience",
            HeadingColor = "#2B2A6B",
            HeadingRuleColor = "#CCCCCC",
            HeadingSize = 10.5f,
            ExperienceLayout = ExperienceLayout.CompanyFirst,
            ShowExperienceLocation = true,
            CompanyColor = "#2B2A6B",
            DatesItalic = true,
            DatesColor = "#666666",
            DateFormat = DateFormat.Iso,
            DateConnector = " - ",
            BulletGlyph = null,
            SkillCategoryColor = "#2B2A6B",
            Order =
            [
                ResumeSection.Summary,
                ResumeSection.Skills,
                ResumeSection.Experience,
                ResumeSection.Education,
                ResumeSection.Certifications,
                ResumeSection.Languages
            ]
        }
    };

    public static ResumeStylePreset Get(int styleId)
    {
        return Presets.TryGetValue(styleId, out var preset) ? preset : Presets[1];
    }
}
