using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Flexis.Domain.Groups;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.Assistant;

/// <summary>The assistant's read-only tools (ADR 062): definitions the model sees.</summary>
public static class AssistantTools
{
    public const string SearchJobs = "search_jobs";
    public const string GetJob = "get_job";
    public const string JobStats = "job_stats";

    public static readonly string[] Periods =
        ["today", "yesterday", "this_week", "last_week", "7d", "30d", "this_month", "last_month", "90d", "this_year", "all"];

    public static readonly string[] Metrics = ["applied", "interviews", "added", "status_changes"];

    public static readonly string[] GroupBys = ["none", "status", "profile", "day", "week"];

    public static IReadOnlyList<AssistantToolDefinition> Definitions(int maxResults) =>
    [
        new AssistantToolDefinition(
            SearchJobs,
            "Search the user's tracked job listings (profile sheets, archives and the search base). Use it for any "
            + "question about specific companies, roles, statuses or recent jobs. Free text in `query` matches company, "
            + "position and job description; the other fields filter. Returns numbered results; cite them as [n]. "
            + $"Returns at most {maxResults} jobs plus the total number of matches.",
            Schema(new Dictionary<string, object>
            {
                ["query"] = new { type = "string", description = "Free text: company, role keywords, a job ID like FX-00123, or a job link." },
                ["company"] = new { type = "string", description = "Company name (fuzzy)." },
                ["position"] = new { type = "string", description = "Position / title keywords (fuzzy)." },
                ["status"] = new { type = "string", description = "Exact sheet status, e.g. Applied, Interview, Banned, Invalid, Expired, Other, or \"none\" for jobs not applied to yet." },
                ["profile"] = new { type = "string", description = "Exact profile name." },
                ["source"] = new { type = "string", @enum = new[] { "profile", "archive", "search-base" }, description = "Where the job is listed." },
                ["added_after"] = new { type = "string", description = "Only jobs added on or after this date (YYYY-MM-DD, group time zone)." },
                ["added_before"] = new { type = "string", description = "Only jobs added before this date (YYYY-MM-DD, group time zone)." },
                ["limit"] = new { type = "integer", minimum = 1, maximum = maxResults, description = "How many results to return." }
            }),
            []),
        new AssistantToolDefinition(
            GetJob,
            "Get one job in detail: status timeline, interviews, whether a resume exists. Pass its job ID (FX-00123) "
            + "or the [n] number of a result shown earlier in this answer.",
            Schema(new Dictionary<string, object>
            {
                ["listing_id"] = new { type = "string", description = "Job ID such as FX-00123." },
                ["ref"] = new { type = "integer", minimum = 1, description = "The [n] number of an earlier result." }
            }),
            []),
        new AssistantToolDefinition(
            JobStats,
            "Count jobs over a period: applications (applied), interviews held, jobs added, or all status changes; "
            + "optionally grouped. Use it for \"how many\" questions.",
            Schema(new Dictionary<string, object>
            {
                ["period"] = new { type = "string", @enum = Periods, description = "Time range in the group's time zone." },
                ["metric"] = new { type = "string", @enum = Metrics, description = "What to count (default applied)." },
                ["group_by"] = new { type = "string", @enum = GroupBys, description = "Breakdown (default none)." }
            }),
            ["period"])
    ];

    private static IReadOnlyDictionary<string, JsonElement> Schema(Dictionary<string, object> properties) =>
        properties.ToDictionary(pair => pair.Key, pair => JsonSerializer.SerializeToElement(pair.Value));

    /// <summary>"Searching Stripe…" for the activity line.</summary>
    public static string Label(string name, JsonElement input)
    {
        string? Str(string key) => input.ValueKind == JsonValueKind.Object
            && input.TryGetProperty(key, out var value) && value.ValueKind == JsonValueKind.String
            && value.GetString() is { Length: > 0 } text
                ? text.Trim()
                : null;

        return name switch
        {
            SearchJobs => (Str("company") ?? Str("query") ?? Str("position") ?? Str("status")) is { } what
                ? $"Searching {Clip(what, 40)}…"
                : "Searching your jobs…",
            GetJob => Str("listing_id") is { } id ? $"Opening {Clip(id, 20)}…" : "Opening job details…",
            JobStats => $"Counting {(Str("metric") ?? "applied") switch { "interviews" => "interviews", "added" => "added jobs", "status_changes" => "status changes", _ => "applications" }}"
                + (Str("period") is { } period ? $" ({period.Replace('_', ' ')})…" : "…"),
            _ => "Working…"
        };
    }

    private static string Clip(string value, int max) => value.Length <= max ? value : value[..(max - 1)] + "…";
}

/// <summary>What the tools may see: the caller's group, permissions, time zone and limits.</summary>
public sealed record AssistantToolContext(
    Guid GroupId,
    IReadOnlyDictionary<PermissionArea, AccessLevel> Permissions,
    TimeZoneInfo TimeZone,
    int MaxResults,
    DateTimeOffset Now);

/// <summary>The outcome of one tool call: text for the model, optional cards for the UI.</summary>
public sealed record AssistantToolExecution(AssistantToolOutput Output, AssistantResultsEventDto? Results);

/// <summary>
/// Runs tool calls for one answer: checks permissions, validates input, caps result sizes and numbers the cards
/// ([1], [2], …) across the answer. Only job-listing fields go to the model; links stay with the cards.
/// </summary>
public sealed class AssistantToolExecutor
{
    public const int MaxCardsPerAnswer = 40;
    public const int MaxToolCallsPerAnswer = 10;
    public const int JdExcerptLength = 400;

    private static readonly Regex Email = new("[\\w.+-]+@[\\w-]+(?:\\.[\\w-]+)+", RegexOptions.Compiled);
    private static readonly Regex Phone = new("(?<!\\w)\\+?\\d[\\d\\s().-]{7,}\\d(?!\\w)", RegexOptions.Compiled);
    private static readonly Regex Url = new("(?:https?://|www\\.)\\S+", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private readonly IAssistantJobSource _source;
    private readonly AssistantToolContext _context;
    private readonly List<AssistantJobRecord> _refs = [];
    private readonly HashSet<string> _allowedUrls = new(StringComparer.Ordinal);
    private AssistantJobSnapshot? _snapshot;
    private int _calls;

    public AssistantToolExecutor(IAssistantJobSource source, AssistantToolContext context)
    {
        _source = source;
        _context = context;
    }

    /// <summary>URLs that appeared on cards in this answer (the only links an answer may keep).</summary>
    public IReadOnlySet<string> AllowedUrls => _allowedUrls;

    public int CardCount => _refs.Count;

    public int Calls => _calls;

    public async Task<AssistantToolExecution> ExecuteAsync(AssistantToolCall call, CancellationToken cancellationToken)
    {
        _calls++;
        if (_calls > MaxToolCallsPerAnswer)
        {
            return Error(call, "Tool call limit for this answer reached. Answer with the results you already have.");
        }

        var denial = Denial(call.Name);
        if (denial is not null)
        {
            return Error(call, denial);
        }

        if (call.Input.ValueKind != JsonValueKind.Object)
        {
            return Error(call, "INVALID_INPUT: the tool input must be a JSON object.");
        }

        try
        {
            return call.Name switch
            {
                AssistantTools.SearchJobs => await SearchAsync(call, cancellationToken),
                AssistantTools.GetJob => await GetJobAsync(call, cancellationToken),
                AssistantTools.JobStats => await StatsAsync(call, cancellationToken),
                _ => Error(call, $"Unknown tool \"{call.Name}\".")
            };
        }
        catch (ToolInputException exception)
        {
            return Error(call, $"INVALID_INPUT: {exception.Message}");
        }
    }

    /// <summary>Null when the caller may use the tool, else the reason (ADR 061 permissions).</summary>
    public string? Denial(string tool)
    {
        var jobs = Level(PermissionArea.JobApplication);
        return tool switch
        {
            AssistantTools.SearchJobs or AssistantTools.GetJob => jobs >= AccessLevel.View
                ? null
                : "PERMISSION_DENIED: the user has no access to Job Application.",
            AssistantTools.JobStats => jobs >= AccessLevel.View || Level(PermissionArea.Statistics) >= AccessLevel.View
                ? null
                : "PERMISSION_DENIED: the user has no access to Job Application or Statistics.",
            _ => null
        };
    }

    private AccessLevel Level(PermissionArea area) =>
        _context.Permissions.TryGetValue(area, out var level) ? level : AccessLevel.Hidden;

    private async Task<AssistantJobSnapshot> SnapshotAsync(CancellationToken cancellationToken) =>
        _snapshot ??= await _source.LoadAsync(_context.GroupId, cancellationToken);

    private async Task<AssistantToolExecution> SearchAsync(AssistantToolCall call, CancellationToken cancellationToken)
    {
        var input = call.Input;
        var query = OptionalString(input, "query", 200);
        var company = OptionalString(input, "company", 120);
        var position = OptionalString(input, "position", 120);
        var status = OptionalString(input, "status", 40);
        var profile = OptionalString(input, "profile", 120);
        var source = OptionalString(input, "source", 20);
        if (source is not null && AssistantQueryParser.NormalizeSource(source) is null)
        {
            throw new ToolInputException("source must be profile, archive or search-base.");
        }

        var after = OptionalDate(input, "added_after");
        var before = OptionalDate(input, "added_before");
        var limit = Math.Clamp(OptionalInt(input, "limit") ?? _context.MaxResults, 1, _context.MaxResults);
        var room = MaxCardsPerAnswer - _refs.Count;
        if (room <= 0)
        {
            return Error(call, "Result limit for this answer reached. Answer with the results you already have.");
        }

        limit = Math.Min(limit, room);
        var parsed = AssistantQueryParser.Parse(query);
        parsed = parsed with
        {
            Kind = parsed.IsEmpty && (company ?? position) is not null ? "fields" : parsed.Kind,
            Company = company ?? parsed.Company,
            Position = position ?? parsed.Position
        };
        var filters = new AssistantSearchFilters(profile, status, source, after, before);
        var snapshot = await SnapshotAsync(cancellationToken);
        var outcome = AssistantJobSearch.Search(snapshot, parsed, filters, limit);

        var cards = outcome.Hits.Select((hit, index) => AddCard(outcome.Records[index], hit, null, null)).ToList();
        var model = new
        {
            total = outcome.Total,
            shown = cards.Count,
            jobs = cards.Select(card => ModelJob(card.Ref, card.Job, includeJd: true)).ToList(),
            note = outcome.Total > cards.Count ? $"{outcome.Total - cards.Count} more matches not shown." : null
        };
        var title = outcome.Total == 0
            ? "No matching jobs"
            : outcome.Total == 1 ? "1 matching job" : $"{outcome.Total} matching jobs";
        var openInSearch = new AssistantSearchRequest(
            string.Join(' ', new[]
            {
                query,
                company is null ? null : $"company:{Quote(company)}",
                position is null ? null : $"position:{Quote(position)}"
            }.Where(part => !string.IsNullOrWhiteSpace(part))),
            profile,
            status,
            AssistantQueryParser.NormalizeSource(source));
        return new AssistantToolExecution(
            new AssistantToolOutput(call.Id, Serialize(model), false),
            new AssistantResultsEventDto(call.Id, "list", title, cards, null, outcome.Total, openInSearch));
    }

    private async Task<AssistantToolExecution> GetJobAsync(AssistantToolCall call, CancellationToken cancellationToken)
    {
        var listingId = OptionalString(call.Input, "listing_id", 40);
        var reference = OptionalInt(call.Input, "ref");
        var snapshot = await SnapshotAsync(cancellationToken);
        AssistantJobRecord? job = null;
        if (listingId is not null)
        {
            var number = JobListingIdentity.ParseCode(listingId)
                ?? throw new ToolInputException($"\"{listingId}\" is not a job ID (FX-00123).");
            job = snapshot.Jobs
                .Where(item => item.IdNumber == number)
                .OrderBy(item => item.SourceKind switch { "profile" => 0, "archive" => 1, "search-base" => 2, _ => 3 })
                .FirstOrDefault();
        }
        else if (reference is { } index)
        {
            job = index >= 1 && index <= _refs.Count ? _refs[index - 1] : null;
            if (job is null)
            {
                throw new ToolInputException($"There is no result [{index}] in this answer.");
            }
        }
        else
        {
            throw new ToolInputException("Pass listing_id or ref.");
        }

        if (job is null)
        {
            return new AssistantToolExecution(
                new AssistantToolOutput(call.Id, Serialize(new { found = false, message = $"No job has the ID {listingId}." }), false),
                null);
        }

        if (_refs.Count >= MaxCardsPerAnswer)
        {
            return Error(call, "Result limit for this answer reached. Answer with the results you already have.");
        }

        var timeline = job.ProfileId is Guid profileId
            ? snapshot.Events
                .Where(item => item.ProfileId == profileId && item.ListingKey == job.ListingKey)
                .OrderBy(item => item.At)
                .Select(item => new AssistantTimelineItemDto(item.Status, item.At))
                .TakeLast(20)
                .ToList()
            : [];
        var interviews = job.ProfileId is Guid owner
            ? snapshot.Interviews
                .Where(item => item.ProfileId == owner && item.ListingKey == job.ListingKey)
                .OrderBy(item => item.HeldAt)
                .Select(item => new AssistantInterviewDto(item.Title, item.ScheduledAt, item.Status))
                .TakeLast(10)
                .ToList()
            : [];
        var card = AddCard(job, AssistantJobSearch.ToHit(job, 1, 100), timeline, interviews);
        var model = new
        {
            found = true,
            job = ModelJob(card.Ref, card.Job, includeJd: true),
            has_resume = card.Job.ResumeUrl.Length > 0,
            has_posting_link = card.Job.Link.Length > 0,
            timeline = timeline.Select(item => new { status = item.Status, at = Date(item.At) }),
            interviews = interviews.Select(item => new
            {
                title = Clip(item.Title, 120),
                scheduled = item.ScheduledAt is { } at ? Date(at) : null,
                status = item.Status
            })
        };
        return new AssistantToolExecution(
            new AssistantToolOutput(call.Id, Serialize(model), false),
            new AssistantResultsEventDto(call.Id, "detail", $"{card.Job.CompanyName} · {card.Job.Position}", [card], null, 1, null));
    }

    private async Task<AssistantToolExecution> StatsAsync(AssistantToolCall call, CancellationToken cancellationToken)
    {
        var period = OptionalString(call.Input, "period", 20) ?? throw new ToolInputException("period is required.");
        if (!AssistantTools.Periods.Contains(period))
        {
            throw new ToolInputException($"period must be one of {string.Join(", ", AssistantTools.Periods)}.");
        }

        var metric = OptionalString(call.Input, "metric", 20) ?? "applied";
        if (!AssistantTools.Metrics.Contains(metric))
        {
            throw new ToolInputException($"metric must be one of {string.Join(", ", AssistantTools.Metrics)}.");
        }

        var groupBy = OptionalString(call.Input, "group_by", 20) ?? "none";
        if (!AssistantTools.GroupBys.Contains(groupBy))
        {
            throw new ToolInputException($"group_by must be one of {string.Join(", ", AssistantTools.GroupBys)}.");
        }

        var snapshot = await SnapshotAsync(cancellationToken);
        var stats = AssistantStats.Compute(snapshot, period, metric, groupBy, _context.TimeZone, _context.Now);
        var model = new
        {
            metric,
            period,
            from = Date(stats.From),
            to = Date(stats.To),
            total = stats.Total,
            buckets = stats.Buckets.Select(item => new { key = item.Label, count = item.Count })
        };
        return new AssistantToolExecution(
            new AssistantToolOutput(call.Id, Serialize(model), false),
            new AssistantResultsEventDto(call.Id, "stats", AssistantStats.Title(metric, period), [], stats, stats.Total, null));
    }

    private AssistantCardDto AddCard(
        AssistantJobRecord job,
        AssistantJobHitDto hit,
        IReadOnlyList<AssistantTimelineItemDto>? timeline,
        IReadOnlyList<AssistantInterviewDto>? interviews)
    {
        _refs.Add(job);
        foreach (var url in new[] { hit.Link, hit.ResumeUrl, hit.SpreadsheetUrl })
        {
            if (AssistantLinks.IsHttpUrl(url))
            {
                _allowedUrls.Add(url.Trim());
            }
        }

        return new AssistantCardDto(_refs.Count, hit, timeline, interviews);
    }

    /// <summary>The only job fields the model sees. No links, no contact data, JD clipped and scrubbed.</summary>
    private object ModelJob(int reference, AssistantJobHitDto job, bool includeJd) => new
    {
        @ref = reference,
        id = job.ListingId.Length > 0 ? job.ListingId : null,
        company = Clip(job.CompanyName, 120),
        position = Clip(job.Position, 160),
        status = job.Status.Length > 0 ? job.Status : "not applied",
        profile = Clip(job.Profile, 80),
        source = job.Source.StartsWith("profile-archive", StringComparison.Ordinal) ? "archive" : job.Source,
        added = job.AddedAt is { } added ? Date(added) : null,
        status_changed = job.StatusChangedAt is { } changed ? Date(changed) : null,
        jd_excerpt = includeJd ? JdExcerpt(job.Jd) : null
    };

    public static string? JdExcerpt(string jd)
    {
        var text = Url.Replace(jd ?? string.Empty, " ");
        text = Email.Replace(text, " ");
        text = Phone.Replace(text, " ");
        text = Regex.Replace(text, "\\s+", " ").Trim();
        if (text.Length == 0)
        {
            return null;
        }

        return text.Length <= JdExcerptLength ? text : text[..(JdExcerptLength - 1)].TrimEnd() + "…";
    }

    private string Date(DateTimeOffset at) =>
        TimeZoneInfo.ConvertTime(at, _context.TimeZone).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static string Serialize(object value) => JsonSerializer.Serialize(value, AssistantJson.Options);

    private static AssistantToolExecution Error(AssistantToolCall call, string message) =>
        new(new AssistantToolOutput(call.Id, message, true), null);

    private static string Clip(string value, int max) => value.Length <= max ? value : value[..(max - 1)] + "…";

    private static string Quote(string value) => value.Contains(' ') ? $"\"{value.Replace("\"", string.Empty)}\"" : value;

    private static string? OptionalString(JsonElement input, string key, int maxLength)
    {
        if (!input.TryGetProperty(key, out var value) || value.ValueKind == JsonValueKind.Null)
        {
            return null;
        }

        if (value.ValueKind != JsonValueKind.String)
        {
            throw new ToolInputException($"{key} must be a string.");
        }

        var text = value.GetString()!.Trim();
        if (text.Length > maxLength)
        {
            throw new ToolInputException($"{key} is longer than {maxLength} characters.");
        }

        return text.Length == 0 ? null : text;
    }

    private static int? OptionalInt(JsonElement input, string key)
    {
        if (!input.TryGetProperty(key, out var value) || value.ValueKind == JsonValueKind.Null)
        {
            return null;
        }

        if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number))
        {
            return number;
        }

        if (value.ValueKind == JsonValueKind.String && int.TryParse(value.GetString(), out var parsed))
        {
            return parsed;
        }

        throw new ToolInputException($"{key} must be an integer.");
    }

    private DateTimeOffset? OptionalDate(JsonElement input, string key)
    {
        var text = OptionalString(input, key, 30);
        if (text is null)
        {
            return null;
        }

        if (!DateTime.TryParseExact(text, ["yyyy-MM-dd", "yyyy-MM-ddTHH:mm:ss", "yyyy-MM-ddTHH:mm:ssZ"],
                CultureInfo.InvariantCulture, DateTimeStyles.None, out var local))
        {
            throw new ToolInputException($"{key} must be a date like 2026-01-31.");
        }

        var utc = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(local.Date, DateTimeKind.Unspecified), _context.TimeZone);
        return new DateTimeOffset(utc, TimeSpan.Zero);
    }

    private sealed class ToolInputException(string message) : Exception(message);
}
