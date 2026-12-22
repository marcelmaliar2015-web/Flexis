using System.Net;
using System.Text;
using System.Text.Json;
using Flexis.Application.JobApplication.Jobright;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Jobright;

/// <summary>
/// Calls the same JSON endpoints the jobright.ai web app uses, with the user's browser cookie.
/// HTTP 401/403 or an error code 41xxx means the session is gone.
/// </summary>
internal sealed class JobrightClient : IJobrightGateway
{
    private const string BaseUrl = "https://jobright.ai";
    private const string UserAgent =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    private readonly HttpClient _http;
    private readonly ILogger<JobrightClient> _logger;

    public JobrightClient(HttpClient http, ILogger<JobrightClient> logger)
    {
        _http = http;
        _logger = logger;
        _http.Timeout = TimeSpan.FromSeconds(45);
    }

    public async Task<JobrightFeedPage> ListRecommendedAsync(
        string session,
        int position,
        int count,
        bool refresh,
        bool newestFirst,
        CancellationToken cancellationToken)
    {
        var url = $"{BaseUrl}/swan/recommend/list/jobs?refresh={(refresh ? "true" : "false")}&sortCondition={(newestFirst ? 1 : 0)}&position={position}&count={count}&syncRerank=false";
        using var document = await GetAsync(session, url, cancellationToken);
        var root = document.RootElement;
        if (!root.TryGetProperty("result", out var result)
            || result.ValueKind != JsonValueKind.Object
            || !result.TryGetProperty("jobList", out var list)
            || list.ValueKind != JsonValueKind.Array)
        {
            return new JobrightFeedPage([], 0);
        }

        var jobs = new List<JobrightJob>();
        foreach (var item in list.EnumerateArray())
        {
            if (ToJob(item) is { } job)
            {
                jobs.Add(job);
            }
        }

        return new JobrightFeedPage(jobs, list.GetArrayLength());
    }

    public async Task<string> GetActiveFilterNameAsync(string session, CancellationToken cancellationToken)
    {
        using var document = await GetAsync(session, $"{BaseUrl}/swan/filter/saved/list", cancellationToken);
        if (document.RootElement.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Array)
        {
            foreach (var filter in result.EnumerateArray())
            {
                if (filter.TryGetProperty("isActive", out var active) && active.ValueKind == JsonValueKind.True)
                {
                    return Str(filter, "filterName");
                }
            }
        }

        return string.Empty;
    }

    public async Task<(string Name, string Fingerprint)> GetActiveFilterAsync(
        string session,
        CancellationToken cancellationToken)
    {
        using var document = await GetAsync(session, $"{BaseUrl}/swan/filter/saved/list", cancellationToken);
        if (document.RootElement.TryGetProperty("result", out var result) && result.ValueKind == JsonValueKind.Array)
        {
            foreach (var filter in result.EnumerateArray())
            {
                if (filter.TryGetProperty("isActive", out var active) && active.ValueKind == JsonValueKind.True)
                {
                    var canonical = Canonical(filter);
                    var hash = System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(canonical));
                    return (Str(filter, "filterName"), Convert.ToHexString(hash)[..32]);
                }
            }
        }

        return (string.Empty, string.Empty);
    }

    // Bookkeeping fields (create/update/last-used times, view counts) change without the filter changing.
    private static readonly System.Text.RegularExpressions.Regex VolatileKey = new(
        "^(create|update|modif|last|view|use)|(time|At|Count)$",
        System.Text.RegularExpressions.RegexOptions.IgnoreCase | System.Text.RegularExpressions.RegexOptions.CultureInvariant);

    /// <summary>The filter's settings as stable text: keys sorted, bookkeeping fields and isActive left out.</summary>
    private static string Canonical(JsonElement element)
    {
        switch (element.ValueKind)
        {
            case JsonValueKind.Object:
                var parts = element.EnumerateObject()
                    .Where(property => property.Name != "isActive" && !VolatileKey.IsMatch(property.Name))
                    .OrderBy(property => property.Name, StringComparer.Ordinal)
                    .Select(property => $"{JsonSerializer.Serialize(property.Name)}:{Canonical(property.Value)}");
                return "{" + string.Join(",", parts) + "}";
            case JsonValueKind.Array:
                return "[" + string.Join(",", element.EnumerateArray().Select(Canonical)) + "]";
            default:
                return element.GetRawText();
        }
    }

    private async Task<JsonDocument> GetAsync(string session, string url, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(HttpMethod.Get, url);
        request.Headers.TryAddWithoutValidation("Cookie", session);
        request.Headers.TryAddWithoutValidation("Accept", "application/json, text/plain, */*");
        request.Headers.TryAddWithoutValidation("x-client-type", "web");
        request.Headers.TryAddWithoutValidation("Referer", $"{BaseUrl}/jobs/recommend");
        request.Headers.TryAddWithoutValidation("User-Agent", UserAgent);

        HttpResponseMessage response;
        try
        {
            response = await _http.SendAsync(request, cancellationToken);
        }
        catch (HttpRequestException exception)
        {
            throw new JobrightRequestException($"jobright.ai could not be reached ({exception.Message}).");
        }
        catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
        {
            throw new JobrightRequestException("jobright.ai did not answer in time.");
        }

        using (response)
        {
            var body = await response.Content.ReadAsStringAsync(cancellationToken);
            var status = (int)response.StatusCode;
            JsonDocument document;
            try
            {
                document = JsonDocument.Parse(body);
            }
            catch (JsonException)
            {
                _logger.LogWarning(
                    "jobright non-JSON answer HTTP {Status} path={Path} body={Body}",
                    status,
                    new Uri(url).AbsolutePath,
                    Snippet(body));
                if (response.StatusCode == HttpStatusCode.Unauthorized)
                {
                    throw new JobrightSessionExpiredException("jobright rejected the session.");
                }

                if (response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests
                    || status >= 500)
                {
                    throw new JobrightRequestException(
                        $"jobright stopped answering for now (HTTP {status}). This happens after many pages in a short time.",
                        limited: true);
                }

                throw new JobrightRequestException($"jobright answered with something that is not data (HTTP {status}).");
            }

            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning(
                    "jobright HTTP {Status} path={Path} body={Body}",
                    status,
                    new Uri(url).AbsolutePath,
                    Snippet(body));
            }

            var root = document.RootElement;
            if (root.ValueKind == JsonValueKind.Object
                && root.TryGetProperty("success", out var success)
                && success.ValueKind == JsonValueKind.False)
            {
                var code = root.TryGetProperty("errorCode", out var codeElement) && codeElement.ValueKind == JsonValueKind.Number
                    ? codeElement.GetInt32()
                    : 0;
                var message = Str(root, "errorMsg");
                document.Dispose();
                if (code is >= 41000 and < 42000 || response.StatusCode == HttpStatusCode.Unauthorized)
                {
                    throw new JobrightSessionExpiredException(message.Length > 0 ? message : "jobright rejected the session.");
                }

                var limited = response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests;
                throw new JobrightRequestException(
                    message.Length > 0 ? $"jobright error {code}: {message}" : $"jobright error {code} (HTTP {status}).",
                    limited);
            }

            if (!response.IsSuccessStatusCode)
            {
                document.Dispose();
                if (response.StatusCode == HttpStatusCode.Unauthorized)
                {
                    throw new JobrightSessionExpiredException("jobright rejected the session.");
                }

                throw new JobrightRequestException(
                    $"jobright stopped answering for now (HTTP {status}). This happens after many pages in a short time.",
                    limited: response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.TooManyRequests || status >= 500);
            }

            return document;
        }
    }

    internal static JobrightJob? ToJob(JsonElement item)
    {
        if (!item.TryGetProperty("jobResult", out var job) || job.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        var jobId = Str(job, "jobId");
        var title = Str(job, "jobTitle");
        var company = item.TryGetProperty("companyResult", out var companyResult) && companyResult.ValueKind == JsonValueKind.Object
            ? Str(companyResult, "companyName")
            : string.Empty;
        if (jobId.Length == 0 || (title.Length == 0 && company.Length == 0))
        {
            return null;
        }

        if (job.TryGetProperty("isDeleted", out var deleted) && deleted.ValueKind == JsonValueKind.True)
        {
            return null;
        }

        var link = FirstNonEmpty(Str(job, "applyLink"), Str(job, "originalUrl"), $"{BaseUrl}/jobs/info/{jobId}");
        return new JobrightJob(jobId, company, title, link, BuildJd(job), Facts(job));
    }

    internal static JobrightJobFacts Facts(JsonElement job)
    {
        var isRemote = Bool(job, "isRemote")
            || Str(job, "workModel").Contains("remote", StringComparison.OrdinalIgnoreCase);
        if (!isRemote
            && job.TryGetProperty("jobLocationWorkModels", out var models)
            && models.ValueKind == JsonValueKind.Array)
        {
            foreach (var model in models.EnumerateArray())
            {
                if (model.ValueKind == JsonValueKind.Object
                    && Strings(model, "workModel").Any(value => value.Contains("remote", StringComparison.OrdinalIgnoreCase)))
                {
                    isRemote = true;
                }
            }
        }

        // publishTime is UTC ("2026-12-18 18:27:03" was "2 minutes ago" at 18:29 UTC).
        DateTimeOffset? published = DateTime.TryParseExact(
            Str(job, "publishTime"),
            "yyyy-MM-dd HH:mm:ss",
            System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal,
            out var parsed)
            ? new DateTimeOffset(parsed, TimeSpan.Zero)
            : null;
        var tags = Strings(job, "recommendationTags").Concat(Strings(job, "jobTags")).ToArray();
        return new JobrightJobFacts(
            isRemote,
            published,
            tags,
            Bool(job, "isClearanceRequired"),
            Bool(job, "isCitizenOnly"),
            Bool(job, "isWorkAuthRequired"));
    }

    private static bool Bool(JsonElement element, string name)
    {
        return element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.True;
    }

    /// <summary>jobright sends a structured JD, not the employer's raw text; this joins it into readable text.</summary>
    internal static string BuildJd(JsonElement job)
    {
        var text = new StringBuilder();
        var facts = new List<string>();
        void Fact(string label, string value)
        {
            if (value.Length > 0)
            {
                facts.Add($"{label}: {value}");
            }
        }

        Fact("Location", string.Join(", ", Strings(job, "jobLocations").DefaultIfEmpty(Str(job, "jobLocation")).Where(value => value.Length > 0)));
        Fact("Work model", Str(job, "workModel"));
        Fact("Seniority", Str(job, "jobSeniority"));
        Fact("Employment", Str(job, "employmentType"));
        Fact("Salary", Str(job, "salaryDesc"));
        if (job.TryGetProperty("minYearsOfExperience", out var years) && years.ValueKind == JsonValueKind.Number && years.GetDouble() > 0)
        {
            Fact("Experience", $"{years.GetDouble():0}+ years");
        }

        Fact("Posted", Str(job, "publishTime"));
        foreach (var fact in facts)
        {
            text.AppendLine(fact);
        }

        void Section(string heading, IEnumerable<string> lines)
        {
            var items = lines.Where(line => line.Length > 0).ToArray();
            if (items.Length == 0)
            {
                return;
            }

            if (text.Length > 0)
            {
                text.AppendLine();
            }

            text.AppendLine(heading);
            foreach (var line in items)
            {
                text.Append("- ").AppendLine(line);
            }
        }

        var summary = Str(job, "jobSummary");
        if (summary.Length > 0)
        {
            if (text.Length > 0)
            {
                text.AppendLine();
            }

            text.AppendLine("Summary:");
            text.AppendLine(summary);
        }

        Section("Responsibilities:", Strings(job, "coreResponsibilities"));
        var required = Array.Empty<string>();
        var preferred = Array.Empty<string>();
        if (job.TryGetProperty("qualifications", out var qualifications) && qualifications.ValueKind == JsonValueKind.Object)
        {
            required = Strings(qualifications, "mustHave").ToArray();
            preferred = Strings(qualifications, "preferredHave").ToArray();
        }

        Section("Required qualifications:", required.Length > 0 ? required : Strings(job, "skillSummaries"));
        Section("Preferred qualifications:", preferred);
        Section("Education:", Strings(job, "educationSummaries"));
        Section("Benefits:", Strings(job, "benefitsSummaries"));
        var whyJoin = Str(job, "whyJoinUs");
        if (whyJoin.Length > 0)
        {
            text.AppendLine().AppendLine("Why join:").AppendLine(whyJoin);
        }

        return text.ToString().Trim();
    }

    private static string Snippet(string body)
    {
        var text = body.Replace('\n', ' ').Replace('\r', ' ').Trim();
        return text.Length > 300 ? text[..300] : text;
    }

    private static string FirstNonEmpty(params string[] values)
    {
        return values.FirstOrDefault(value => value.Length > 0) ?? string.Empty;
    }

    private static string Str(JsonElement element, string name)
    {
        return element.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
            ? (value.GetString() ?? string.Empty).Replace('\u00a0', ' ').Trim()
            : string.Empty;
    }

    private static IEnumerable<string> Strings(JsonElement element, string name)
    {
        if (!element.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray())
        {
            if (item.ValueKind == JsonValueKind.String && item.GetString() is { } text && text.Trim().Length > 0)
            {
                yield return text.Replace('\u00a0', ' ').Trim();
            }
        }
    }
}
