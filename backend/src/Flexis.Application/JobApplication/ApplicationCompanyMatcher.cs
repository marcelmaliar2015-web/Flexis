using System.Globalization;
using System.Text;

namespace Flexis.Application.JobApplication;

/// <summary>How sure a company-name match is.</summary>
public enum CompanyMatchKind
{
    None = 0,

    /// <summary>Same name once spacing, punctuation, accents and legal suffixes (Inc, LLC…) are ignored.</summary>
    Exact = 3,

    /// <summary>Same name apart from generic words (Technologies, Labs, Group…) or a whole-word extension
    /// ("Acme" vs "Acme Health"), or a one-letter typo in a long name.</summary>
    Close = 2
}

/// <summary>
/// Compares company names from a mail and a sheet row. Strict enough that different companies sharing a word
/// ("Capital One" / "Capital Group") never match, loose enough that "Acme, Inc." / "ACME" / "Acme Technologies"
/// do. Every rule works on whole words, never on substrings, so "Meta" never matches "Metabase".
/// </summary>
public static class ApplicationCompanyMatcher
{
    private static readonly HashSet<string> LegalWords = new(StringComparer.Ordinal)
    {
        "inc", "incorporated", "llc", "l", "ltd", "limited", "corp", "corporation", "co", "company", "plc", "gmbh",
        "ag", "sa", "sas", "bv", "nv", "lp", "llp", "pbc", "pc", "pllc", "pty", "srl", "spa", "oy", "ab", "as", "kk"
    };

    /// <summary>Words that describe what a company is rather than which one it is.</summary>
    private static readonly HashSet<string> GenericWords = new(StringComparer.Ordinal)
    {
        "the", "technologies", "technology", "tech", "labs", "lab", "group", "holdings", "holding", "systems",
        "software", "solutions", "services", "global", "international", "worldwide", "usa", "us", "america",
        "americas", "hq", "io", "app", "apps", "digital", "enterprises", "enterprise", "partners", "ventures"
    };

    /// <summary>Normalized words of a name with legal suffixes dropped ("Acme, Inc." → ["acme"]).</summary>
    public static string[] CoreWords(string? name)
    {
        var text = RemoveDiacritics((name ?? string.Empty).ToLowerInvariant())
            .Replace("&", " and ", StringComparison.Ordinal)
            .Replace("'s", string.Empty, StringComparison.Ordinal)
            .Replace("’s", string.Empty, StringComparison.Ordinal);
        var words = new List<string>();
        var current = new StringBuilder();
        foreach (var ch in text)
        {
            if (char.IsLetterOrDigit(ch))
            {
                current.Append(ch);
            }
            else if (ch is '.' or '\'' or '’')
            {
                // "A.I." → "ai", "O'Reilly" → "oreilly"
            }
            else if (current.Length > 0)
            {
                words.Add(current.ToString());
                current.Clear();
            }
        }

        if (current.Length > 0)
        {
            words.Add(current.ToString());
        }

        // Drop legal suffixes from the end only ("Co" in the middle can be part of a name).
        while (words.Count > 1 && LegalWords.Contains(words[^1]))
        {
            words.RemoveAt(words.Count - 1);
        }

        return words.ToArray();
    }

    private static string[] DistinctiveWords(string[] core)
    {
        var words = core.Where(word => !GenericWords.Contains(word) && word != "and").ToArray();
        return words.Length > 0 ? words : core;
    }

    public static CompanyMatchKind Compare(string? a, string? b)
    {
        var coreA = CoreWords(a);
        var coreB = CoreWords(b);
        if (coreA.Length == 0 || coreB.Length == 0)
        {
            return CompanyMatchKind.None;
        }

        var compactA = string.Concat(coreA);
        var compactB = string.Concat(coreB);
        if (compactA.Length < 2 || compactB.Length < 2)
        {
            return CompanyMatchKind.None;
        }

        // "Data Bricks" = "Databricks", "Acme, Inc." = "ACME"
        if (compactA == compactB)
        {
            return CompanyMatchKind.Exact;
        }

        var distinctA = DistinctiveWords(coreA);
        var distinctB = DistinctiveWords(coreB);
        var distinctCompactA = string.Concat(distinctA);
        var distinctCompactB = string.Concat(distinctB);

        // "Acme Technologies" = "Acme", "The Acme Group" = "Acme" (needs a real name left, not just "AI")
        if (distinctCompactA == distinctCompactB && distinctCompactA.Length >= 3)
        {
            return CompanyMatchKind.Close;
        }

        // Whole-word extension: "Mercury" vs "Mercury Insurance", "Booz Allen" vs "Booz Allen Hamilton". Compared on
        // the full names (so "Capital Group" is not shortened to "Capital"), and the shorter name must be distinctive
        // on its own: 2+ words, or one 5+ letter word that isn't an everyday word ("Capital", "General", "First"…).
        var (shortWords, longWords) = coreA.Length <= coreB.Length ? (coreA, coreB) : (coreB, coreA);
        if (shortWords[0] == "the" && shortWords.Length > 1)
        {
            shortWords = shortWords[1..];
        }

        if (longWords[0] == "the" && longWords.Length > 1)
        {
            longWords = longWords[1..];
        }

        if (shortWords.Length < longWords.Length
            && longWords.Take(shortWords.Length).SequenceEqual(shortWords, StringComparer.Ordinal)
            && (shortWords.Length >= 2 || (shortWords[0].Length >= 5 && !CommonWords.Contains(shortWords[0]))))
        {
            return CompanyMatchKind.Close;
        }

        // One typo in a long name ("Accenture" / "Accentrue").
        if (distinctCompactA.Length >= 7
            && distinctCompactB.Length >= 7
            && Math.Abs(distinctCompactA.Length - distinctCompactB.Length) <= 1
            && TypoDistance(distinctCompactA, distinctCompactB) <= 1)
        {
            return CompanyMatchKind.Close;
        }

        return CompanyMatchKind.None;
    }

    /// <summary>0..1 overlap of the meaningful words of two job titles (seniority and filler words ignored).</summary>
    public static double TitleSimilarity(string? a, string? b)
    {
        var wordsA = TitleWords(a);
        var wordsB = TitleWords(b);
        if (wordsA.Count == 0 || wordsB.Count == 0)
        {
            return 0;
        }

        var shared = wordsA.Count(wordsB.Contains);
        return (double)shared / Math.Max(wordsA.Count, wordsB.Count);
    }

    /// <summary>How many meaningful words a job title has (filler such as "Senior" or "Remote" left out).</summary>
    public static int TitleWordCount(string? title) => TitleWords(title).Count;

    private static readonly HashSet<string> TitleFiller = new(StringComparer.Ordinal)
    {
        "a", "an", "the", "and", "of", "for", "to", "in", "at", "with", "remote", "hybrid", "onsite", "us", "usa",
        "i", "ii", "iii", "iv", "1", "2", "3", "sr", "jr", "senior", "junior", "lead", "staff", "principal", "mid",
        "level", "entry", "contract", "full", "time", "part"
    };

    private static HashSet<string> TitleWords(string? title)
    {
        return CoreWords(title)
            .Where(word => !TitleFiller.Contains(word))
            .Select(word => word.Length > 3 && word.EndsWith('s') ? word[..^1] : word)
            .ToHashSet(StringComparer.Ordinal);
    }

    private static string RemoveDiacritics(string text)
    {
        var decomposed = text.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        foreach (var ch in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(ch) != UnicodeCategory.NonSpacingMark)
            {
                builder.Append(ch);
            }
        }

        return builder.ToString().Normalize(NormalizationForm.FormC);
    }

    /// <summary>Edit distance where swapping two neighbouring letters counts as one typo.</summary>
    private static int TypoDistance(string a, string b)
    {
        var d = new int[a.Length + 1, b.Length + 1];
        for (var i = 0; i <= a.Length; i++)
        {
            d[i, 0] = i;
        }

        for (var j = 0; j <= b.Length; j++)
        {
            d[0, j] = j;
        }

        for (var i = 1; i <= a.Length; i++)
        {
            for (var j = 1; j <= b.Length; j++)
            {
                var cost = a[i - 1] == b[j - 1] ? 0 : 1;
                d[i, j] = Math.Min(Math.Min(d[i - 1, j] + 1, d[i, j - 1] + 1), d[i - 1, j - 1] + cost);
                if (i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1])
                {
                    d[i, j] = Math.Min(d[i, j], d[i - 2, j - 2] + 1);
                }
            }
        }

        return d[a.Length, b.Length];
    }

    /// <summary>Everyday words that start many unrelated company names, so alone they never extend to a longer name.</summary>
    private static readonly HashSet<string> CommonWords = new(StringComparer.Ordinal)
    {
        "capital", "general", "american", "national", "first", "united", "global", "first", "world", "bank",
        "health", "medical", "dental", "care", "data", "digital", "smart", "north", "south", "eastern", "western",
        "pacific", "atlantic", "central", "premier", "advanced", "applied", "integrated", "modern", "alpha", "delta",
        "summit", "pioneer", "liberty", "eagle", "insight", "vision", "bright", "quantum", "rapid", "union",
        "standard", "federal", "royal", "metro", "urban", "green", "black", "white", "silver", "golden", "point",
        "bridge", "river", "mountain", "ocean", "horizon", "frontier", "future", "power", "energy", "media", "cloud",
        "network", "security", "financial", "insurance", "health", "home", "family", "community", "citizens",
        "people", "public", "trust", "allied", "associated", "consolidated", "continental", "international"
    };
}
