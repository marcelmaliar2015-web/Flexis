using System.Text;
using System.Text.Json;
using Flexis.Application.JobApplication.Fetch;
using static Flexis.Infrastructure.JobBoards.JobBoardHttp;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>Lever Postings API (descriptions included in the list).</summary>
internal sealed class LeverClient : IJobBoardGateway
{
    private const string BaseUrl = "https://api.lever.co/v0/postings";
    private readonly HttpClient _http;

    public LeverClient(HttpClient http)
    {
        _http = http;
        Configure(_http);
    }

    public string Provider => FetchEngines.Lever;

    public bool NeedsDetail => false;

    public string BoardUrl(string token) => $"https://jobs.lever.co/{Uri.EscapeDataString(token)}";

    public Task<FetchedJob> CompleteAsync(string token, FetchedJob job, CancellationToken cancellationToken) => Task.FromResult(job);

    public async Task<IReadOnlyList<FetchedJob>> ListAsync(string token, string companyName, CancellationToken cancellationToken)
    {
        using var document = await GetAsync(_http, "Lever", $"{BaseUrl}/{Uri.EscapeDataString(token)}?mode=json", cancellationToken);
        var jobs = new List<FetchedJob>();
        if (document.RootElement.ValueKind == JsonValueKind.Array)
        {
            foreach (var item in document.RootElement.EnumerateArray())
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
        var title = Str(item, "text");
        if (id.Length == 0 || title.Length == 0)
        {
            return null;
        }

        var categories = Obj(item, "categories");
        var locationText = Str(categories, "location");
        var all = Strings(categories, "allLocations").ToArray();
        var workplace = Str(item, "workplaceType").ToLowerInvariant();
        var remote = workplace == "remote" || (workplace is "" or "unspecified" && (MentionsRemote(locationText) || all.Any(MentionsRemote)));
        var location = FetchLocations.WithCodes(FetchLocations.Resolve([locationText, .. all]), [Str(item, "country")]);
        DateTimeOffset? published = item.TryGetProperty("createdAt", out var created) && created.ValueKind == JsonValueKind.Number
            ? DateTimeOffset.FromUnixTimeMilliseconds(created.GetInt64())
            : null;

        var text = new StringBuilder(Str(item, "descriptionPlain"));
        if (item.TryGetProperty("lists", out var lists) && lists.ValueKind == JsonValueKind.Array)
        {
            foreach (var list in lists.EnumerateArray())
            {
                text.AppendLine().AppendLine().AppendLine(Str(list, "text")).Append(FetchText.HtmlToText(Str(list, "content")));
            }
        }

        if (Str(item, "additionalPlain") is { Length: > 0 } additional)
        {
            text.AppendLine().AppendLine().Append(additional);
        }

        var description = text.ToString().Trim();
        var jd = FetchText.BuildJd(
        [
            ("Location", all.Length > 1 ? string.Join(", ", all) : locationText),
            ("Work model", workplace switch { "remote" => "Remote", "hybrid" => "Hybrid", "onsite" => "On-site", _ => remote ? "Remote" : string.Empty }),
            ("Employment", Str(categories, "commitment")),
            ("Team", Str(categories, "team")),
            ("Posted", FetchText.PostedFact(published)),
            ("Source", "Lever"),
        ], description);
        return new FetchedJob(
            FetchEngines.Lever,
            id.ToLowerInvariant(),
            companyName,
            title,
            Str(item, "hostedUrl"),
            jd,
            Facts(remote, published, location, description, null));
    }
}
