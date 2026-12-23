using System.Text.Json;
using Flexis.Application.JobApplication.Fetch;
using static Flexis.Infrastructure.JobBoards.JobBoardHttp;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>
/// Greenhouse Job Board API. The board list is light (no description); <see cref="CompleteAsync"/> reads one
/// posting with its content.
/// </summary>
internal sealed class GreenhouseClient : IJobBoardGateway
{
    private const string BaseUrl = "https://boards-api.greenhouse.io/v1/boards";
    private readonly HttpClient _http;

    public GreenhouseClient(HttpClient http)
    {
        _http = http;
        Configure(_http);
    }

    public string Provider => FetchEngines.Greenhouse;

    public bool NeedsDetail => true;

    public string BoardUrl(string token) => $"https://job-boards.greenhouse.io/{Uri.EscapeDataString(token)}";

    public async Task<IReadOnlyList<FetchedJob>> ListAsync(string token, string companyName, CancellationToken cancellationToken)
    {
        using var document = await GetAsync(_http, "Greenhouse", $"{BaseUrl}/{Uri.EscapeDataString(token)}/jobs", cancellationToken);
        var jobs = new List<FetchedJob>();
        if (document.RootElement.TryGetProperty("jobs", out var list) && list.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in list.EnumerateArray())
            {
                if (ToJob(item, companyName, withContent: false, token) is { } job)
                {
                    jobs.Add(job);
                }
            }
        }

        return jobs;
    }

    public async Task<FetchedJob> CompleteAsync(string token, FetchedJob job, CancellationToken cancellationToken)
    {
        using var document = await GetAsync(
            _http,
            "Greenhouse",
            $"{BaseUrl}/{Uri.EscapeDataString(token)}/jobs/{Uri.EscapeDataString(job.ExternalId)}",
            cancellationToken);
        return ToJob(document.RootElement, job.Company, withContent: true, token) ?? job;
    }

    internal static FetchedJob? ToJob(JsonElement item, string companyName, bool withContent, string? token = null)
    {
        var id = item.TryGetProperty("id", out var idValue) && idValue.ValueKind == JsonValueKind.Number ? idValue.GetInt64().ToString() : string.Empty;
        var title = Str(item, "title");
        if (id.Length == 0 || title.Length == 0)
        {
            return null;
        }

        var company = Str(item, "company_name") is { Length: > 0 } name ? name : companyName;
        var locationName = Str(Obj(item, "location"), "name");
        var offices = new List<string>();
        if (item.TryGetProperty("offices", out var officeList) && officeList.ValueKind == JsonValueKind.Array)
        {
            offices.AddRange(officeList.EnumerateArray().Select(office => Str(office, "name")).Where(office => office.Length > 0));
        }

        var location = FetchLocations.Resolve([locationName, .. offices]);
        var remote = MentionsRemote(locationName) || offices.Any(MentionsRemote);
        var published = Date(Str(item, "first_published")) ?? Date(Str(item, "updated_at"));
        var description = withContent ? FetchText.HtmlToText(Str(item, "content")) : string.Empty;
        var department = item.TryGetProperty("departments", out var departments) && departments.ValueKind == JsonValueKind.Array
            ? string.Join(", ", departments.EnumerateArray().Select(entry => Str(entry, "name")).Where(entry => entry.Length > 0))
            : string.Empty;
        var jd = withContent
            ? FetchText.BuildJd(
            [
                ("Location", locationName),
                ("Work model", remote ? "Remote" : string.Empty),
                ("Department", department),
                ("Posted", FetchText.PostedFact(published)),
                ("Source", "Greenhouse"),
            ], description)
            : string.Empty;
        return new FetchedJob(
            FetchEngines.Greenhouse,
            id,
            company,
            title,
            ApplyLink(Str(item, "absolute_url"), token, id),
            jd,
            Facts(remote, published, location, description, Str(item, "language")));
    }

    /// <summary>
    /// The Greenhouse-hosted posting. Some companies point "absolute_url" at their own careers site
    /// (stripe.com/jobs?gh_jid=…); Greenhouse's own job page + application form is used instead.
    /// </summary>
    internal static string ApplyLink(string absoluteUrl, string? token, string id)
    {
        if (absoluteUrl.Contains("greenhouse.io/", StringComparison.OrdinalIgnoreCase) || string.IsNullOrWhiteSpace(token))
        {
            return absoluteUrl;
        }

        var host = absoluteUrl.Contains(".eu.greenhouse.io", StringComparison.OrdinalIgnoreCase) ? "job-boards.eu.greenhouse.io" : "job-boards.greenhouse.io";
        return $"https://{host}/embed/job_app?for={Uri.EscapeDataString(token)}&token={Uri.EscapeDataString(id)}";
    }
}
