namespace Flexis.Application.JobApplication.Fetch;

/// <summary>The built-in presets a group gets when it has none. Both are ordinary, editable presets.</summary>
public static class FetchPresetDefaults
{
    /// <summary>Technical roles, matching the titles already in the user's sheets. jobright ignores this.</summary>
    public static readonly string[] TechRoles =
        [
        "Engineer", "Engineering", "Developer", "Architect", "Software", "Programmer", "Data", "Analyst", "Scientist", "Machine Learning", "ML", "AI", "DevOps", "SRE", "Site Reliability", "Security", "Platform", "Cloud", "Infrastructure", "Full Stack", "Full-Stack", "Backend", "Back-end", "Frontend", "Front-end", "QA", "Technical", "Solutions"
    ];

    public const string UnitedStatesName = "United States · Remote";
    public const string UnitedStatesDescription =
        "Remote U.S. roles from the last 24 hours. Skips No-H1B, clearance, hybrid/on-site and non-U.S. regions. The settings jobright used before presets.";

    public const string LatinAmericaName = "Latin America · Remote (English)";
    public const string LatinAmericaDescription =
        "Fully remote roles open to Latin America (or worldwide), posted in English, from the last 24 hours. Skips U.S.-only, citizen-only, clearance and Spanish/Portuguese-fluency roles.";

    public static FetchPresetFilters UnitedStates => new()
    {
        Sort = FetchPresetFilters.SortRecent,
        RemoteOnly = true,
        PostedWithinHours = 24,
        Locations = ["us"],
        AcceptWorldwide = true,
        AcceptUnspecifiedLocation = true,
        EnglishOnly = false,
        RoleKeywords = TechRoles,
        ExcludeTitleWords =
        [
            "Intern", "Internship", "Volunteer", "Unpaid", "Hybrid", "Onsite", "On-site", "Clearance", "LATAM",
            "EMEA", "EU", "Canada", "India", "Pakistan", "Vietnam", "Manager", "Partner"
        ],
        SkipNoH1b = true,
        SkipCitizenOnly = false,
        SkipClearanceRequired = true,
        SkipWorkAuthRequired = false,
        SkipTags = [],
        AdvancedEnabled = true,
        IncludeTitleWords = [],
        ExcludeJdWords = ["clearance", "security clearance", "relocation", "relocate", "hybrid", "federal", "government"],
        ExcludeCompanies = ["CrowdStrike", "Google"],
        ExcludeLinkSites = ["linkedin.com", "indeed.com", "jobright.ai"],
        OnePerCompany = true,
        OnePerCompanyDays = 6,
        RememberChecked = true,
        RememberDays = 3,
        PreferredTitles = []
    };

    public static FetchPresetFilters LatinAmerica => new()
    {
        Sort = FetchPresetFilters.SortRecent,
        RemoteOnly = true,
        PostedWithinHours = 24,
        Locations = ["latam"],
        AcceptWorldwide = true,
        AcceptUnspecifiedLocation = false,
        EnglishOnly = true,
        RoleKeywords = TechRoles,
        ExcludeTitleWords =
        [
            "Intern", "Internship", "Volunteer", "Unpaid", "Hybrid", "Onsite", "On-site", "In-office", "Clearance",
            "US Only", "U.S. Only", "USA Only", "EMEA", "EU", "Europe", "APAC", "Canada", "India", "Pakistan",
            "Vietnam", "Philippines", "Manager", "Partner"
        ],
        SkipNoH1b = false,
        SkipCitizenOnly = true,
        SkipClearanceRequired = true,
        SkipWorkAuthRequired = true,
        SkipTags = [],
        AdvancedEnabled = true,
        IncludeTitleWords = [],
        ExcludeJdWords =
        [
            "clearance", "security clearance", "relocation", "relocate", "hybrid", "on-site", "in-office", "federal",
            "government", "fluent in Spanish", "fluency in Spanish", "Spanish fluency", "native Spanish",
            "fluent in Portuguese", "fluency in Portuguese", "Portuguese fluency", "native Portuguese", "bilingual",
            "advanced Portuguese", "Portuguese is required", "Portuguese required", "Portuguese-speaking",
            "Portuguese speaker", "speak Portuguese", "Spanish-speaking", "Spanish speaker", "speak Spanish",
            "US residents only", "U.S. residents only", "must reside in the US", "must be located in the US",
            "must be based in the US"
        ],
        ExcludeCompanies = ["CrowdStrike", "Google"],
        ExcludeLinkSites = ["linkedin.com", "indeed.com", "jobright.ai"],
        OnePerCompany = true,
        OnePerCompanyDays = 6,
        RememberChecked = true,
        RememberDays = 3,
        PreferredTitles = []
    };
}
