using Flexis.Application.JobApplication;

namespace Flexis.Application.MailCheck;

/// <summary>
/// Finds which of the user's applications an interview mail is about when the mail itself doesn't say the company
/// plainly, as with scheduling services (Cronofy, Calendly, GoodTime…) or agencies: the company names on the
/// profile sheets are looked up, whole words only, in the mail's subject, text and calendar invitation, and in the
/// invitation organizer's mail domain ("…@thestategroup.com" → The State Group).
/// </summary>
public static class MailCompanyFinder
{
    /// <summary>A sheet row's company and job title.</summary>
    public sealed record SheetRow(string Company, string Position);

    private const double SameTitle = 0.67;

    /// <summary>The sheet company the mail names, or "" when none is found or several are equally likely.
    /// A row whose job title matches <paramref name="jobTitle"/> wins; a one-word company name ("Eaton") only
    /// counts when its title matches too or it appears in the subject or the organizer's domain, so an everyday
    /// word in the text isn't taken for a company.</summary>
    public static string Find(
        string subject,
        string text,
        string? organizerEmail,
        string jobTitle,
        IEnumerable<SheetRow> rows)
    {
        var subjectText = Padded(subject);
        var allText = Padded(subject + "\n" + text);
        var domains = Domains(organizerEmail);
        var hits = new List<(string Company, bool TitleMatch, bool Strong, int Words)>();
        foreach (var group in rows
                     .Where(row => row.Company.Trim().Length > 0)
                     .GroupBy(row => string.Join(' ', Core(row.Company))))
        {
            var words = Core(group.First().Company);
            var phrase = string.Join(' ', words);
            if (phrase.Replace(" ", string.Empty, StringComparison.Ordinal).Length < 4)
            {
                continue;
            }

            var inSubject = subjectText.Contains(" " + phrase + " ", StringComparison.Ordinal);
            var inText = inSubject || allText.Contains(" " + phrase + " ", StringComparison.Ordinal);
            var inDomain = domains.Contains(string.Concat(words)) || domains.Contains(string.Concat(ApplicationCompanyMatcher.CoreWords(group.First().Company)));
            if (!inText && !inDomain)
            {
                continue;
            }

            var titleMatch = jobTitle.Trim().Length > 0
                && group.Any(row => string.Equals(row.Position.Trim(), jobTitle.Trim(), StringComparison.OrdinalIgnoreCase)
                    || ApplicationCompanyMatcher.TitleSimilarity(row.Position, jobTitle) >= SameTitle);
            if (words.Length == 1 && !titleMatch && !inSubject && !inDomain)
            {
                continue;
            }

            hits.Add((group.First().Company.Trim(), titleMatch, inSubject || inDomain, words.Length));
        }

        var best = hits
            .OrderByDescending(hit => hit.TitleMatch)
            .ThenByDescending(hit => hit.Strong)
            .ThenByDescending(hit => hit.Words)
            .ToList();
        if (best.Count == 0)
        {
            return string.Empty;
        }

        // Two equally good candidates: don't guess.
        if (best.Count > 1
            && best[0].TitleMatch == best[1].TitleMatch
            && best[0].Strong == best[1].Strong
            && best[0].Words == best[1].Words)
        {
            return string.Empty;
        }

        return best[0].Company;
    }

    /// <summary>The one company whose application has exactly this job title (2+ meaningful words, so not just
    /// "Engineer"), or "" when none or several do. For mails that name only the role.</summary>
    public static string ByExactTitle(string jobTitle, IEnumerable<SheetRow> rows)
    {
        var title = jobTitle.Trim();
        if (ApplicationCompanyMatcher.TitleWordCount(title) < 2)
        {
            return string.Empty;
        }

        var companies = rows
            .Where(row => row.Company.Trim().Length > 0
                && string.Equals(row.Position.Trim(), title, StringComparison.OrdinalIgnoreCase))
            .GroupBy(row => string.Join(' ', Core(row.Company)))
            .Select(group => group.First().Company.Trim())
            .Take(2)
            .ToList();
        return companies.Count == 1 ? companies[0] : string.Empty;
    }

    /// <summary>A company name's words without a leading "The" ("The State Group" → "state group").</summary>
    private static string[] Core(string company)
    {
        var words = ApplicationCompanyMatcher.CoreWords(company);
        return words.Length > 1 && words[0] == "the" ? words[1..] : words;
    }

    private static string Padded(string text) => " " + string.Join(' ', ApplicationCompanyMatcher.CoreWords(text)) + " ";

    /// <summary>The labels of the organizer's mail domain, without the top level ("jobs.acme.co.uk" → jobs, acme).</summary>
    private static HashSet<string> Domains(string? email)
    {
        var at = email?.LastIndexOf('@') ?? -1;
        if (email is null || at < 0)
        {
            return [];
        }

        var labels = email[(at + 1)..].ToLowerInvariant().Split('.', StringSplitOptions.RemoveEmptyEntries);
        return labels.Take(Math.Max(1, labels.Length - 1))
            .Select(label => label.Replace("-", string.Empty, StringComparison.Ordinal))
            .ToHashSet(StringComparer.Ordinal);
    }
}
