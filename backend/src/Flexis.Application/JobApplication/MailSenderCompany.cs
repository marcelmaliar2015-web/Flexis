namespace Flexis.Application.JobApplication;

/// <summary>
/// The company a sender's mail domain names ("talent@mail.ecmc.org" → "ecmc"), for matching a mail to a sheet row
/// when the mail itself names no company. Personal mail, job boards, applicant-tracking and scheduling services
/// name no employer, so they give nothing. An agency's domain does give its own name, which simply matches no row.
/// </summary>
public static class MailSenderCompany
{
    private static readonly HashSet<string> NotEmployers = new(StringComparer.OrdinalIgnoreCase)
    {
        // Personal mail.
        "gmail", "googlemail", "outlook", "hotmail", "live", "msn", "yahoo", "ymail", "aol", "icloud", "me", "mac",
        "proton", "protonmail", "pm", "gmx", "zoho", "yandex", "mail", "fastmail", "hey",
        // Job boards and networks.
        "linkedin", "indeed", "indeedemail", "ziprecruiter", "glassdoor", "dice", "monster", "careerbuilder",
        "wellfound", "angellist", "hired", "jobright", "himalayas", "otta", "builtin", "simplyhired", "handshake",
        // Applicant tracking and scheduling.
        "greenhouse", "greenhouse-mail", "lever", "hire", "ashbyhq", "ashby", "myworkday", "workday", "workdaymail",
        "icims", "smartrecruiters", "jobvite", "bamboohr", "breezy", "workable", "recruitee", "teamtailor", "jazzhr",
        "applytojob", "successfactors", "taleo", "oracle", "oraclecloud", "paylocity", "paycom", "adp", "ukg",
        "ultipro", "rippling", "gem", "goodtime", "modernloop", "calendly", "zoom", "microsoft", "google", "teams",
        "hirevue", "codesignal", "hackerrank", "karat", "brighthire", "metaview", "paradox", "olivia", "phenom",
        "avature", "eightfold", "beamery", "dover", "pinpointhq", "recruiterflow", "manatal", "freshteam", "sendgrid",
        "mailchimp", "mailgun", "amazonses", "sparkpost", "mandrillapp",
    };

    /// <summary>Second-level labels that belong to the country suffix ("acme.co.uk").</summary>
    private static readonly HashSet<string> SuffixLabels = new(StringComparer.OrdinalIgnoreCase)
    {
        "co", "com", "org", "net", "ac", "gov", "edu", "ltd", "plc",
    };

    /// <summary>The employer word of the sender's domain, or "" when there is none.</summary>
    public static string FromAddress(string? fromAddress)
    {
        var text = (fromAddress ?? string.Empty).Trim();
        var close = text.LastIndexOf('>');
        var open = text.LastIndexOf('<');
        if (open >= 0 && close > open)
        {
            text = text[(open + 1)..close];
        }

        var at = text.LastIndexOf('@');
        if (at < 0 || at == text.Length - 1)
        {
            return string.Empty;
        }

        var labels = text[(at + 1)..].Trim().TrimEnd('.').ToLowerInvariant().Split('.', StringSplitOptions.RemoveEmptyEntries);
        if (labels.Length < 2)
        {
            return string.Empty;
        }

        // Drop the top-level label, then a country suffix's second level ("co" in acme.co.uk).
        var index = labels.Length - 2;
        if (index > 0 && labels[^1].Length == 2 && SuffixLabels.Contains(labels[index]))
        {
            index--;
        }

        var name = labels[index];
        return name.Length < 2 || NotEmployers.Contains(name) ? string.Empty : name;
    }
}
