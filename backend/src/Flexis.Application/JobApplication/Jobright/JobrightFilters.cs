using System.Text.Json;
using System.Text.RegularExpressions;
using Flexis.Application.Common;

namespace Flexis.Application.JobApplication.Jobright;

/// <summary>
/// Flexis-side filters applied to every jobright job before it is added to the sheet.
/// Basic filters use jobright's own job fields; the advanced auto check adds word, company,
/// link-site and one-job-per-company rules. Stored as JSON on the connection.
/// </summary>
public sealed record JobrightFilterSettings
{
    public static readonly int[] PostedWithinOptions = [0, 6, 12, 24, 48, 72, 168];

    /// <summary>"recent" = newest first (jobright sortCondition 1); "recommended" = jobright's ranking (0).</summary>
    public string Sort { get; init; } = SortRecent;

    public const string SortRecent = "recent";
    public const string SortRecommended = "recommended";

    [System.Text.Json.Serialization.JsonIgnore]
    public bool NewestFirst => !string.Equals(Sort, SortRecommended, StringComparison.OrdinalIgnoreCase);

    public bool RemoteOnly { get; init; } = true;

    /// <summary>
    /// Catch-up: when a run adds fewer than New jobs per run, the shortfall is added to the next run's amount
    /// (up to one extra run's worth).
    /// </summary>
    public bool CatchUpShortfall { get; init; }

    /// <summary>0 = any age.</summary>
    public int PostedWithinHours { get; init; } = 24;

    public IReadOnlyList<string> ExcludeTitleWords { get; init; } =
    [
        "Intern", "Internship", "Volunteer", "Unpaid", "Hybrid", "Onsite", "On-site", "Clearance",
        "LATAM", "EMEA", "EU", "Canada", "India", "Pakistan", "Vietnam"
    ];

    public bool SkipNoH1b { get; init; } = true;

    public bool SkipCitizenOnly { get; init; } = true;

    public bool SkipClearanceRequired { get; init; } = true;

    public bool SkipWorkAuthRequired { get; init; }

    /// <summary>Extra jobright tags to skip, matched case-insensitively (for example "No H1B").</summary>
    public IReadOnlyList<string> SkipTags { get; init; } = [];

    public bool AdvancedEnabled { get; init; }

    /// <summary>Empty = any title. Otherwise the title must contain at least one of these words.</summary>
    public IReadOnlyList<string> IncludeTitleWords { get; init; } = [];

    public IReadOnlyList<string> ExcludeJdWords { get; init; } =
    [
        "clearance", "security clearance", "drug test", "relocation", "relocate", "hybrid", "federal", "government"
    ];

    public IReadOnlyList<string> ExcludeCompanies { get; init; } = [];

    public IReadOnlyList<string> ExcludeLinkSites { get; init; } = ["linkedin.com", "indeed.com", "jobright.ai"];

    public bool OnePerCompany { get; init; } = true;

    /// <summary>
    /// Only rows added to the tab within this many days count as "company already in the tab".
    /// 0 = any time.
    /// </summary>
    public int OnePerCompanyDays { get; init; } = 6;

    public const int MaxOnePerCompanyDays = 365;

    /// <summary>Fetch history: skip jobs an earlier run already checked (added, duplicate or filtered out).</summary>
    public bool RememberChecked { get; init; } = true;

    /// <summary>How long a checked job is remembered.</summary>
    public int RememberDays { get; init; } = 30;

    public const int MaxRememberDays = 365;

    /// <summary>When one company has several jobs, the title matching the earliest entry here wins.</summary>
    public IReadOnlyList<string> PreferredTitles { get; init; } = [];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static JobrightFilterSettings FromJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new JobrightFilterSettings();
        }

        try
        {
            return JsonSerializer.Deserialize<JobrightFilterSettings>(json, Json) ?? new JobrightFilterSettings();
        }
        catch (JsonException)
        {
            return new JobrightFilterSettings();
        }
    }

    public string ToJson() => JsonSerializer.Serialize(this, Json);

    /// <summary>Trims and de-duplicates the lists and checks the limits.</summary>
    public JobrightFilterSettings Normalized()
    {
        if (!PostedWithinOptions.Contains(PostedWithinHours))
        {
            throw new ValidationFailedException("Choose a \"Posted within\" value from the list.");
        }

        if (OnePerCompanyDays < 0 || OnePerCompanyDays > MaxOnePerCompanyDays)
        {
            throw new ValidationFailedException(
                $"One job per company: days must be 0 (any time) to {MaxOnePerCompanyDays}.");
        }

        if (RememberDays < 1 || RememberDays > MaxRememberDays)
        {
            throw new ValidationFailedException($"Fetch history: remember jobs for 1 to {MaxRememberDays} days.");
        }

        if (Sort is not (SortRecent or SortRecommended))
        {
            throw new ValidationFailedException("Choose an order from the list.");
        }

        return this with
        {
            ExcludeTitleWords = Clean(ExcludeTitleWords, "Exclude title words"),
            SkipTags = Clean(SkipTags, "Skip jobright tags"),
            IncludeTitleWords = Clean(IncludeTitleWords, "Title must include"),
            ExcludeJdWords = Clean(ExcludeJdWords, "Exclude JD words"),
            ExcludeCompanies = Clean(ExcludeCompanies, "Exclude companies"),
            ExcludeLinkSites = Clean(ExcludeLinkSites.Select(CleanSite), "Skip links from"),
            PreferredTitles = Clean(PreferredTitles, "Preferred titles")
        };
    }

    private static string CleanSite(string value)
    {
        var text = (value ?? string.Empty).Trim().ToLowerInvariant();
        if (Uri.TryCreate(text.Contains("://") ? text : $"https://{text}", UriKind.Absolute, out var uri))
        {
            text = uri.Host;
        }

        return text.StartsWith("www.", StringComparison.Ordinal) ? text[4..] : text;
    }

    private static string[] Clean(IEnumerable<string>? values, string label)
    {
        var result = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in values ?? [])
        {
            var value = Regex.Replace((raw ?? string.Empty).Trim(), @"\s+", " ");
            if (value.Length == 0 || !seen.Add(value))
            {
                continue;
            }

            if (value.Length > 120)
            {
                throw new ValidationFailedException($"{label}: \"{value[..40]}…\" is too long (120 characters max).");
            }

            result.Add(value);
        }

        if (result.Count > 300)
        {
            throw new ValidationFailedException($"{label}: 300 entries max.");
        }

        return result.ToArray();
    }
}

/// <summary>Why a job was filtered out; the label is shown in the run summary.</summary>
public enum JobrightFilterReason
{
    NotRemote,
    TooOld,
    TitleWord,
    NoH1b,
    CitizenOnly,
    Clearance,
    WorkAuth,
    Tag,
    TitleMissingIncludeWord,
    JdWord,
    Company,
    LinkSite,
    CompanyAlreadyInTab,
    SameCompanyInRun
}

/// <summary>Compiled form of <see cref="JobrightFilterSettings"/> for one run.</summary>
public sealed class JobrightJobFilter
{
    private readonly JobrightFilterSettings _settings;
    private readonly Regex? _excludeTitle;
    private readonly Regex? _includeTitle;
    private readonly Regex? _excludeJd;
    private readonly HashSet<string> _excludedCompanies;
    private readonly HashSet<string> _skipTags;
    private readonly DateTimeOffset _now;

    public JobrightJobFilter(JobrightFilterSettings settings, DateTimeOffset now)
    {
        _settings = settings;
        _now = now;
        _excludeTitle = WordPattern(settings.ExcludeTitleWords);
        _includeTitle = settings.AdvancedEnabled ? WordPattern(settings.IncludeTitleWords) : null;
        _excludeJd = settings.AdvancedEnabled ? WordPattern(settings.ExcludeJdWords) : null;
        _excludedCompanies = settings.AdvancedEnabled
            ? new HashSet<string>(settings.ExcludeCompanies.Select(CompanyKey), StringComparer.Ordinal)
            : [];
        _skipTags = new HashSet<string>(settings.SkipTags.Select(tag => tag.Trim().ToLowerInvariant()), StringComparer.Ordinal);
    }

    public bool OnePerCompany => _settings.AdvancedEnabled && _settings.OnePerCompany;

    public bool NewestFirst => _settings.NewestFirst;

    public bool RememberChecked => _settings.RememberChecked;

    public int RememberDays => _settings.RememberDays;

    /// <summary>True when the job is older than the Posted within limit (false when there is no limit).</summary>
    public bool IsTooOld(JobrightJob job)
    {
        return _settings.PostedWithinHours > 0
            && job.Facts.PublishedAt is { } published
            && published < _now.AddHours(-_settings.PostedWithinHours);
    }

    public int PostedWithinHours => _settings.PostedWithinHours;

    /// <summary>
    /// Whether an existing tab row still blocks its company. Rows without an Added time count
    /// (safer than adding a duplicate).
    /// </summary>
    public bool CountsForOnePerCompany(DateTimeOffset? addedAt)
    {
        return _settings.OnePerCompanyDays <= 0
            || addedAt is null
            || addedAt.Value >= _now.AddDays(-_settings.OnePerCompanyDays);
    }

    public JobrightFilterReason? Check(JobrightJob job)
    {
        var facts = job.Facts;
        if (_settings.RemoteOnly && !facts.IsRemote)
        {
            return JobrightFilterReason.NotRemote;
        }

        if (_settings.PostedWithinHours > 0
            && facts.PublishedAt is { } published
            && published < _now.AddHours(-_settings.PostedWithinHours))
        {
            return JobrightFilterReason.TooOld;
        }

        if (_excludeTitle?.IsMatch(job.Position) == true)
        {
            return JobrightFilterReason.TitleWord;
        }

        var tags = facts.Tags.Select(tag => tag.Trim().ToLowerInvariant()).ToArray();
        if (_settings.SkipNoH1b && tags.Contains("no h1b"))
        {
            return JobrightFilterReason.NoH1b;
        }

        if (_settings.SkipCitizenOnly && (facts.CitizenOnly || tags.Contains("u.s. citizen only")))
        {
            return JobrightFilterReason.CitizenOnly;
        }

        if (_settings.SkipClearanceRequired && facts.ClearanceRequired)
        {
            return JobrightFilterReason.Clearance;
        }

        if (_settings.SkipWorkAuthRequired && facts.WorkAuthRequired)
        {
            return JobrightFilterReason.WorkAuth;
        }

        if (_skipTags.Count > 0 && tags.Any(_skipTags.Contains))
        {
            return JobrightFilterReason.Tag;
        }

        if (!_settings.AdvancedEnabled)
        {
            return null;
        }

        if (_includeTitle is not null && !_includeTitle.IsMatch(job.Position))
        {
            return JobrightFilterReason.TitleMissingIncludeWord;
        }

        if (_excludeJd?.IsMatch(job.Jd) == true)
        {
            return JobrightFilterReason.JdWord;
        }

        if (_excludedCompanies.Contains(CompanyKey(job.Company)))
        {
            return JobrightFilterReason.Company;
        }

        if (IsExcludedSite(job.Link))
        {
            return JobrightFilterReason.LinkSite;
        }

        return null;
    }

    /// <summary>Higher is better: earlier entries in Preferred titles score higher; 0 when none match.</summary>
    public int PreferenceScore(string title)
    {
        var preferred = _settings.PreferredTitles;
        for (var index = 0; index < preferred.Count; index++)
        {
            if (title.Contains(preferred[index], StringComparison.OrdinalIgnoreCase))
            {
                return preferred.Count - index;
            }
        }

        return 0;
    }

    public static string CompanyKey(string? company)
    {
        return Regex.Replace((company ?? string.Empty).Trim().ToLowerInvariant(), @"\s+", " ");
    }

    public static string Label(JobrightFilterReason reason) => reason switch
    {
        JobrightFilterReason.NotRemote => "not remote",
        JobrightFilterReason.TooOld => "posted too long ago",
        JobrightFilterReason.TitleWord => "excluded title word",
        JobrightFilterReason.NoH1b => "No H1B",
        JobrightFilterReason.CitizenOnly => "U.S. citizen only",
        JobrightFilterReason.Clearance => "clearance required",
        JobrightFilterReason.WorkAuth => "work authorization required",
        JobrightFilterReason.Tag => "skipped tag",
        JobrightFilterReason.TitleMissingIncludeWord => "title has no required word",
        JobrightFilterReason.JdWord => "excluded JD word",
        JobrightFilterReason.Company => "excluded company",
        JobrightFilterReason.LinkSite => "link site skipped",
        JobrightFilterReason.CompanyAlreadyInTab => "company added recently",
        JobrightFilterReason.SameCompanyInRun => "another job at the same company",
        _ => reason.ToString()
    };

    private bool IsExcludedSite(string link)
    {
        if (!_settings.AdvancedEnabled || _settings.ExcludeLinkSites.Count == 0)
        {
            return false;
        }

        if (!Uri.TryCreate(link, UriKind.Absolute, out var uri))
        {
            return false;
        }

        var host = uri.Host.ToLowerInvariant();
        return _settings.ExcludeLinkSites.Any(site =>
            host == site || host.EndsWith("." + site, StringComparison.Ordinal));
    }

    /// <summary>Whole-word, case-insensitive match for any of the words (works for "C++" or ".NET" too).</summary>
    private static Regex? WordPattern(IReadOnlyList<string> words)
    {
        if (words.Count == 0)
        {
            return null;
        }

        var alternatives = string.Join("|", words.Select(word => Regex.Escape(word.Trim())));
        return new Regex(
            $@"(?<![\p{{L}}\p{{N}}])(?:{alternatives})(?![\p{{L}}\p{{N}}])",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant,
            TimeSpan.FromSeconds(1));
    }
}
