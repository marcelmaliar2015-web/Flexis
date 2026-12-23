namespace Flexis.Domain.Groups;

/// <summary>
/// One tab of a page (ADR 066). <see cref="Key"/> is the page's <c>?tab=</c> value; <see cref="Id"/> ("Area.key") is
/// what permission strings and the API use.
/// </summary>
public sealed record PermissionTab(PermissionArea Area, string Key, string Label, string Description)
{
    public string Id => PermissionTabs.IdOf(Area, Key);
}

/// <summary>
/// The tab catalog (ADR 066): the single source of truth for which tabs can be given their own access level. The web
/// app renders the permission editor from it (GET /api/group/permission-catalog); the keys match the pages' tab ids.
/// </summary>
public static class PermissionTabs
{
    public static IReadOnlyList<PermissionTab> All { get; } =
    [
        // Job Application (the order is the page's tab order)
        Tab(PermissionArea.JobApplication, "operations", "Pipeline", "Pipeline runs, bulk runs and the resume generation queue"),
        Tab(PermissionArea.JobApplication, "applications", "Applications", "Application tracker with mail confirmations"),
        Tab(PermissionArea.JobApplication, "interviews", "Interviews", "Interview board, invite suggestions and the calendar"),
        Tab(PermissionArea.JobApplication, "profiles", "Profiles", "Profiles, their details and rates"),
        Tab(PermissionArea.JobApplication, "resume", "Resume", "Generated resumes and resume settings"),
        Tab(PermissionArea.JobApplication, "sources", "Sources", "Job sources and locations"),
        Tab(PermissionArea.JobApplication, "search", "Search", "Search across all job listings"),
        Tab(PermissionArea.JobApplication, "financial", "Financial", "Earnings, invoices and payments"),

        // Mail Check
        Tab(PermissionArea.MailCheck, "need-action", "Need action", "Mail that needs a reply or a decision"),
        Tab(PermissionArea.MailCheck, "inbox", "Pinned", "Pinned mail"),
        Tab(PermissionArea.MailCheck, "deleted", "Deleted", "Mail Flexis trashed, with restore"),
        Tab(PermissionArea.MailCheck, "check", "Check", "Manual checks of the mailboxes"),

        // Statistics
        Tab(PermissionArea.Statistics, "overview", "Overview", "Headline numbers"),
        Tab(PermissionArea.Statistics, "trends", "Trends", "Charts over time"),
        Tab(PermissionArea.Statistics, "applications", "Applications", "Application statistics"),
        Tab(PermissionArea.Statistics, "jobright", "Job fetch", "Job fetch statistics"),
        Tab(PermissionArea.Statistics, "mail-check", "Mail Check", "Mail Check statistics"),

        // Automation
        Tab(PermissionArea.Automation, "sources", "Sources", "Job fetch feeds, presets and company boards"),
        Tab(PermissionArea.Automation, "pipelines", "Pipelines", "Pipeline schedules and runs"),
        Tab(PermissionArea.Automation, "mail", "Mail Check", "Automatic mail checks"),
        Tab(PermissionArea.Automation, "unlock", "Status unlock", "Temporary profile status unlocks"),

        // Usage
        Tab(PermissionArea.Usage, "overview", "Overview", "AI usage and cost overview"),
        Tab(PermissionArea.Usage, "mail-check", "Mail Check", "AI usage of Mail Check"),
        Tab(PermissionArea.Usage, "resume", "Resume generation", "AI usage of resume generation"),
        Tab(PermissionArea.Usage, "breakdown", "Breakdown", "Usage by key, model and purpose"),
        Tab(PermissionArea.Usage, "keys", "API keys & limits", "Usage per API key"),
        Tab(PermissionArea.Usage, "log", "Request log", "Every AI request"),

        // Logs
        Tab(PermissionArea.Logs, "job-application", "Job Application", "Job Application activity log"),
        Tab(PermissionArea.Logs, "mail-check", "Mail Check", "Mail Check activity log")
    ];

    private static readonly Dictionary<string, PermissionTab> ById =
        All.ToDictionary(tab => tab.Id, StringComparer.OrdinalIgnoreCase);

    public static string IdOf(PermissionArea area, string key) => $"{area}.{key}";

    public static IReadOnlyList<PermissionTab> For(PermissionArea area) => All.Where(tab => tab.Area == area).ToList();

    public static PermissionTab? Find(PermissionArea area, string key) =>
        ById.GetValueOrDefault(IdOf(area, key));

    /// <summary>"JobApplication.interviews" (any case) → the tab; null when it is not in the catalog.</summary>
    public static PermissionTab? FindById(string? id) =>
        id is null ? null : ById.GetValueOrDefault(id.Trim());

    private static PermissionTab Tab(PermissionArea area, string key, string label, string description) =>
        new(area, key, label, description);
}
