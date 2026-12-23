using System.Text.Json;
using Flexis.Application.JobApplication.Fetch;
using static Flexis.Infrastructure.JobBoards.JobBoardHttp;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>Ashby public job board API (descriptions included). Hybrid is not remote here, even though Ashby flags it so.</summary>
internal sealed class AshbyClient : IJobBoardGateway
{
    private const string BaseUrl = "https://api.ashbyhq.com/posting-api/job-board";
    private readonly HttpClient _http;

    public AshbyClient(HttpClient http)
    {
        _http = http;
        Configure(_http);
    }

    public string Provider => FetchEngines.Ashby;

    public bool NeedsDetail => false;

    public string BoardUrl(string token) => $"https://jobs.ashbyhq.com/{Uri.EscapeDataString(token)}";

    public Task<FetchedJob> CompleteAsync(string token, FetchedJob job, CancellationToken cancellationToken) => Task.FromResult(job);

    public async Task<IReadOnlyList<FetchedJob>> ListAsync(string token, string companyName, CancellationToken cancellationToken)
    {
        using var document = await GetAsync(
            _http,
            "Ashby",
            $"{BaseUrl}/{Uri.EscapeDataString(token)}?includeCompensation=true",
            cancellationToken);
        var jobs = new List<FetchedJob>();
        if (document.RootElement.TryGetProperty("jobs", out var list) && list.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in list.EnumerateArray())
            {
                if (ToJob(item, companyName.Length > 0 ? companyName : token) is { } job)
                {
                    jobs.Add(job);
                }
            }
        }

        return jobs;
    }

    internal static FetchedJob? ToJob(JsonElement item, string companyName)
    {
        var id = Str(item, "id");
        var title = Str(item, "title");
        if (id.Length == 0 || title.Length == 0)
        {
            return null;
        }

        if (item.TryGetProperty("isListed", out var listed) && listed.ValueKind == JsonValueKind.False)
        {
            return null;
        }

        var workplace = Str(item, "workplaceType");
        var isRemoteFlag = item.TryGetProperty("isRemote", out var flag) && flag.ValueKind == JsonValueKind.True;
        var remote = workplace.Length > 0 ? workplace.Equals("Remote", StringComparison.OrdinalIgnoreCase) : isRemoteFlag;
        var texts = new List<string> { Str(item, "location"), Country(item) };
        if (item.TryGetProperty("secondaryLocations", out var secondary) && secondary.ValueKind == JsonValueKind.Array)
        {
            foreach (var entry in secondary.EnumerateArray())
            {
                texts.Add(Str(entry, "location"));
                texts.Add(Country(entry));
            }
        }

        var location = FetchLocations.Resolve(texts.ToArray());
        var published = Date(Str(item, "publishedAt"));
        var description = Str(item, "descriptionPlain") is { Length: > 0 } plain ? plain : FetchText.HtmlToText(Str(item, "descriptionHtml"));
        var jd = FetchText.BuildJd(
        [
            ("Location", string.Join(", ", texts.Where((text, index) => index % 2 == 0 && text.Length > 0).Distinct())),
            ("Work model", workplace),
            ("Employment", Str(item, "employmentType")),
            ("Salary", Str(Obj(item, "compensation"), "compensationTierSummary")),
            ("Department", Str(item, "department")),
            ("Posted", FetchText.PostedFact(published)),
            ("Source", "Ashby"),
        ], description);
        return new FetchedJob(
            FetchEngines.Ashby,
            id.ToLowerInvariant(),
            companyName,
            title,
            Str(item, "jobUrl"),
            jd,
            Facts(remote, published, location, description, null));
    }

    private static string Country(JsonElement element) =>
        Str(Obj(Obj(element, "address"), "postalAddress"), "addressCountry");
}
