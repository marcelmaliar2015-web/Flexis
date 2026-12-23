using System.Text.Json;
using System.Text.RegularExpressions;
using Flexis.Application.Common;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>
/// The settings of a search preset, applied to every job a feed reads. Property names keep the JSON shape of the
/// former jobright filters, so presets migrated from them read back unchanged.
/// </summary>
public sealed record FetchPresetFilters
{
    public static readonly int[] PostedWithinOptions = [0, 6, 12, 24, 48, 72, 168];

    public const string SortRecent = "recent";
    public const string SortRecommended = "recommended";

    /// <summary>jobright only: "recent" = newest first; "recommended" = jobright's ranking.</summary>
    public string Sort { get; init; } = SortRecent;

    [System.Text.Json.Serialization.JsonIgnore]
    public bool NewestFirst => !string.Equals(Sort, SortRecommended, StringComparison.OrdinalIgnoreCase);

    /// <summary>Fully remote roles only (hybrid does not count).</summary>
    public bool RemoteOnly { get; init; } = true;

    /// <summary>0 = any age.</summary>
    public int PostedWithinHours { get; init; } = 24;

    /// <summary>Location catalog keys (see <see cref="FetchLocations"/>). Empty = any location.</summary>
    public IReadOnlyList<string> Locations { get; init; } = [];

    /// <summary>With Locations set: jobs open to any country pass.</summary>
    public bool AcceptWorldwide { get; init; } = true;

    /// <summary>With Locations set: remote jobs that name no country pass.</summary>
    public bool AcceptUnspecifiedLocation { get; init; } = true;

    /// <summary>
    /// Every engine except jobright (whose own filter picks roles): the title must contain one of these words.
    /// Empty = any role.
    /// </summary>
    public IReadOnlyList<string> RoleKeywords { get; init; } = [];

    /// <summary>Skip postings not written in English.</summary>
    public bool EnglishOnly { get; init; }

    public IReadOnlyList<string> ExcludeTitleWords { get; init; } =
    [
        "Intern", "Internship", "Volunteer", "Unpaid", "Hybrid", "Onsite", "On-site", "Clearance"
    ];

    /// <summary>Skip jobs that won't sponsor a visa (jobright "No H1B" tag, or the JD says so).</summary>
    public bool SkipNoH1b { get; init; }

    public bool SkipCitizenOnly { get; init; } = true;

    public bool SkipClearanceRequired { get; init; } = true;

    public bool SkipWorkAuthRequired { get; init; }

    /// <summary>Extra jobright tags to skip, matched case-insensitively.</summary>
    public IReadOnlyList<string> SkipTags { get; init; } = [];

    public bool AdvancedEnabled { get; init; }

    /// <summary>Empty = any title. Otherwise the title must contain at least one of these words.</summary>
    public IReadOnlyList<string> IncludeTitleWords { get; init; } = [];

    public IReadOnlyList<string> ExcludeJdWords { get; init; } = [];

    public IReadOnlyList<string> ExcludeCompanies { get; init; } = [];

    public IReadOnlyList<string> ExcludeLinkSites { get; init; } = ["linkedin.com", "indeed.com"];

    public bool OnePerCompany { get; init; } = true;

    /// <summary>Only tab rows added within this many days block their company. 0 = any time.</summary>
    public int OnePerCompanyDays { get; init; } = 6;

    public const int MaxOnePerCompanyDays = 365;

    /// <summary>Fetch history: don't add back jobs an earlier run added (row since removed).</summary>
    public bool RememberChecked { get; init; } = true;

    public int RememberDays { get; init; } = 30;

    public const int MaxRememberDays = 365;

    /// <summary>When one company has several jobs, the title matching the earliest entry here wins.</summary>
    public IReadOnlyList<string> PreferredTitles { get; init; } = [];

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static FetchPresetFilters FromJson(string? json)
    {
        if (string.IsNullOrWhiteSpace(json))
        {
            return new FetchPresetFilters();
        }

        try
        {
            return JsonSerializer.Deserialize<FetchPresetFilters>(json, Json) ?? new FetchPresetFilters();
        }
        catch (JsonException)
        {
            return new FetchPresetFilters();
        }
    }

    public string ToJson() => JsonSerializer.Serialize(this, Json);

    /// <summary>Trims and de-duplicates the lists and checks the limits.</summary>
    public FetchPresetFilters Normalized()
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

        var locations = Clean(Locations, "Locations").Select(item => item.ToLowerInvariant()).Distinct().ToArray();
        foreach (var key in locations)
        {
            if (FetchLocations.Find(key) is null)
            {
                throw new ValidationFailedException($"Locations: \"{key}\" is not a known location.");
            }
        }

        return this with
        {
            Locations = locations,
            RoleKeywords = Clean(RoleKeywords, "Role keywords"),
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

/// <summary>Why a job was filtered out; the label is shown in run summaries.</summary>
public enum FetchFilterReason
{
    NotRemote,
    TooOld,
    TitleWord,
    OutsideLocations,
    NotRole,
    NotEnglish,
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

/// <summary>Compiled form of <see cref="FetchPresetFilters"/> for one run.</summary>
public sealed class FetchJobFilter
{
    private readonly FetchPresetFilters _settings;
    private readonly Regex? _excludeTitle;
    private readonly Regex? _roleTitle;
    private readonly Regex? _includeTitle;
    private readonly Regex? _excludeJd;
    private readonly HashSet<string> _excludedCompanies;
    private readonly HashSet<string> _skipTags;
    private readonly HashSet<string> _countries;
    private readonly DateTimeOffset _now;

    public FetchJobFilter(FetchPresetFilters settings, DateTimeOffset now)
    {
        _settings = settings;
        _now = now;
        _excludeTitle = WordPattern(settings.ExcludeTitleWords);
        _roleTitle = WordPattern(settings.RoleKeywords);
        _includeTitle = settings.AdvancedEnabled ? WordPattern(settings.IncludeTitleWords) : null;
        _excludeJd = settings.AdvancedEnabled ? WordPattern(settings.ExcludeJdWords) : null;
        _excludedCompanies = settings.AdvancedEnabled
            ? new HashSet<string>(settings.ExcludeCompanies.Select(CompanyKey), StringComparer.Ordinal)
            : [];
        _skipTags = new HashSet<string>(settings.SkipTags.Select(tag => tag.Trim().ToLowerInvariant()), StringComparer.Ordinal);
        _countries = FetchLocations.Countries(settings.Locations);
    }

    public FetchPresetFilters Settings => _settings;

    public bool OnePerCompany => _settings.AdvancedEnabled && _settings.OnePerCompany;

    public bool NewestFirst => _settings.NewestFirst;

    public bool RememberChecked => _settings.RememberChecked;

    public int RememberDays => _settings.RememberDays;

    public int PostedWithinHours => _settings.PostedWithinHours;

    /// <summary>Oldest publish time a job may have (null = any age).</summary>
    public DateTimeOffset? OldestAllowed => _settings.PostedWithinHours > 0 ? _now.AddHours(-_settings.PostedWithinHours) : null;

    /// <summary>True when the job is older than the Posted within limit (false when there is no limit).</summary>
    public bool IsTooOld(DateTimeOffset? publishedAt) =>
        OldestAllowed is { } oldest && publishedAt is { } published && published < oldest;

    public bool IsTooOld(FetchedJob job) => IsTooOld(job.Facts.PublishedAt);

    /// <summary>Whether an existing tab row still blocks its company. Rows without an Added time count.</summary>
    public bool CountsForOnePerCompany(DateTimeOffset? addedAt)
    {
        return _settings.OnePerCompanyDays <= 0
            || addedAt is null
            || addedAt.Value >= _now.AddDays(-_settings.OnePerCompanyDays);
    }

    /// <summary>
    /// Checks the job against the preset. <paramref name="light"/> = only rules that need no job description
    /// (used before an engine spends a request on the full posting).
    /// </summary>
    public FetchFilterReason? Check(FetchedJob job, bool light = false)
    {
        var facts = job.Facts;
        if (_settings.RemoteOnly && !facts.IsRemote)
        {
            return FetchFilterReason.NotRemote;
        }

        if (IsTooOld(facts.PublishedAt))
        {
            return FetchFilterReason.TooOld;
        }

        if (_excludeTitle?.IsMatch(job.Position) == true)
        {
            return FetchFilterReason.TitleWord;
        }

        if (_roleTitle is not null && job.Engine != FetchEngines.Jobright && !_roleTitle.IsMatch(job.Position))
        {
            return FetchFilterReason.NotRole;
        }

        if (_countries.Count > 0 && facts.Location is { } location && !InLocations(location))
        {
            return FetchFilterReason.OutsideLocations;
        }

        if (_settings.AdvancedEnabled)
        {
            if (_includeTitle is not null && !_includeTitle.IsMatch(job.Position))
            {
                return FetchFilterReason.TitleMissingIncludeWord;
            }

            if (_excludedCompanies.Contains(CompanyKey(job.Company)))
            {
                return FetchFilterReason.Company;
            }

            if (IsExcludedSite(job.Link))
            {
                return FetchFilterReason.LinkSite;
            }
        }

        if (light)
        {
            return null;
        }

        if (_settings.EnglishOnly && !FetchText.LooksEnglish(job.Position, job.Jd, facts.Language))
        {
            return FetchFilterReason.NotEnglish;
        }

        var tags = facts.Tags.Select(tag => tag.Trim().ToLowerInvariant()).ToArray();
        if (_settings.SkipNoH1b && (facts.NoSponsorship || tags.Contains("no h1b")))
        {
            return FetchFilterReason.NoH1b;
        }

        if (_settings.SkipCitizenOnly && (facts.CitizenOnly || tags.Contains("u.s. citizen only")))
        {
            return FetchFilterReason.CitizenOnly;
        }

        if (_settings.SkipClearanceRequired && facts.ClearanceRequired)
        {
            return FetchFilterReason.Clearance;
        }

        if (_settings.SkipWorkAuthRequired && facts.WorkAuthRequired)
        {
            return FetchFilterReason.WorkAuth;
        }

        if (_skipTags.Count > 0 && tags.Any(_skipTags.Contains))
        {
            return FetchFilterReason.Tag;
        }

        if (_excludeJd?.IsMatch(job.Jd) == true)
        {
            return FetchFilterReason.JdWord;
        }

        return null;
    }

    /// <summary>Fits the preset's quick checks (remote, location, role, title words, company), whatever its age.</summary>
    public bool FitsIgnoringAge(FetchedJob job) => Check(job, light: true) is null or FetchFilterReason.TooOld;

    /// <summary>
    /// Whether a board whose remote jobs are open to <paramref name="regions"/> (see <see cref="BoardRegions"/>)
    /// can have a job for this preset. Always true without a location or remote-only rule.
    /// </summary>
    public bool MayHaveJobsIn(IReadOnlyCollection<string> regions)
    {
        if (_countries.Count == 0 || !_settings.RemoteOnly)
        {
            return true;
        }

        return regions.Any(_countries.Contains)
            || (_settings.AcceptWorldwide && regions.Contains(BoardRegions.Worldwide))
            || (_settings.AcceptUnspecifiedLocation && regions.Contains(BoardRegions.Unspecified));
    }

    private bool InLocations(FetchLocation location)
    {
        if (location.Countries.Any(_countries.Contains))
        {
            return true;
        }

        if (location.Worldwide)
        {
            return _settings.AcceptWorldwide;
        }

        return location.Countries.Count == 0 && _settings.AcceptUnspecifiedLocation;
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

    public static string CompanyKey(string? company) => FetchKeys.CompanyKey(company);

    public static string Label(FetchFilterReason reason) => reason switch
    {
        FetchFilterReason.NotRemote => "not remote",
        FetchFilterReason.TooOld => "posted too long ago",
        FetchFilterReason.TitleWord => "excluded title word",
        FetchFilterReason.OutsideLocations => "outside the preset's locations",
        FetchFilterReason.NotRole => "not one of the preset's roles",
        FetchFilterReason.NotEnglish => "not in English",
        FetchFilterReason.NoH1b => "No H1B",
        FetchFilterReason.CitizenOnly => "U.S. citizen only",
        FetchFilterReason.Clearance => "clearance required",
        FetchFilterReason.WorkAuth => "work authorization required",
        FetchFilterReason.Tag => "skipped tag",
        FetchFilterReason.TitleMissingIncludeWord => "title has no required word",
        FetchFilterReason.JdWord => "excluded JD word",
        FetchFilterReason.Company => "excluded company",
        FetchFilterReason.LinkSite => "link site skipped",
        FetchFilterReason.CompanyAlreadyInTab => "company added recently",
        FetchFilterReason.SameCompanyInRun => "another job at the same company",
        _ => reason.ToString()
    };

    private bool IsExcludedSite(string link)
    {
        if (_settings.ExcludeLinkSites.Count == 0 || !Uri.TryCreate(link, UriKind.Absolute, out var uri))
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
