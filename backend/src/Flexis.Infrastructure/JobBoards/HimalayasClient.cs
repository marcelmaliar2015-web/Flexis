using System.Globalization;
using System.Text.Json;
using Flexis.Application.JobApplication.Fetch;
using static Flexis.Infrastructure.JobBoards.JobBoardHttp;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>Himalayas public API (https://himalayas.app/jobs/api). Every listing is remote.</summary>
internal sealed class HimalayasClient : IHimalayasGateway
{
    private const string BaseUrl = "https://himalayas.app/jobs/api";
    private readonly HttpClient _http;

    public HimalayasClient(HttpClient http)
    {
        _http = http;
        Configure(_http);
    }

    public async Task<HimalayasPage> BrowseAsync(string? cursor, CancellationToken cancellationToken)
    {
        var url = cursor is { Length: > 0 } ? $"{BaseUrl}?limit=20&cursor={Uri.EscapeDataString(cursor)}" : $"{BaseUrl}?limit=20";
        using var document = await GetAsync(_http, "Himalayas", url, cancellationToken);
        var next = Str(document.RootElement, "nextCursor");
        return Page(document.RootElement, next.Length > 0 ? next : null);
    }

    public async Task<HimalayasPage> SearchAsync(string query, int page, CancellationToken cancellationToken)
    {
        var url = $"{BaseUrl}/search?q={Uri.EscapeDataString(query)}&sort=recent&page={Math.Max(1, page)}";
        using var document = await GetAsync(_http, "Himalayas", url, cancellationToken);
        return Page(document.RootElement, null);
    }

    private static HimalayasPage Page(JsonElement root, string? nextCursor)
    {
        var jobs = new List<FetchedJob>();
        var raw = 0;
        if (root.TryGetProperty("jobs", out var list) && list.ValueKind == JsonValueKind.Array)
        {
            raw = list.GetArrayLength();
            foreach (var item in list.EnumerateArray())
            {
                if (ToJob(item) is { } job)
                {
                    jobs.Add(job);
                }
            }
        }

        return new HimalayasPage(jobs, raw, nextCursor);
    }

    internal static FetchedJob? ToJob(JsonElement item)
    {
        var guid = Str(item, "guid");
        var title = Str(item, "title");
        var company = Str(item, "companyName");
        if (guid.Length == 0 || title.Length == 0)
        {
            return null;
        }

        DateTimeOffset? published = item.TryGetProperty("pubDate", out var pub) && pub.ValueKind == JsonValueKind.Number
            ? DateTimeOffset.FromUnixTimeSeconds(pub.GetInt64())
            : null;
        var restrictions = Strings(item, "locationRestrictions").ToArray();
        var location = restrictions.Length == 0
            ? new FetchLocation(new HashSet<string>(), true, "Worldwide")
            : FetchLocations.Resolve(restrictions);
        var description = FetchText.HtmlToText(Str(item, "description"));
        var salary = string.Empty;
        if (item.TryGetProperty("minSalary", out var min) && min.ValueKind == JsonValueKind.Number)
        {
            var max = item.TryGetProperty("maxSalary", out var maxValue) && maxValue.ValueKind == JsonValueKind.Number ? maxValue.GetDecimal() : (decimal?)null;
            salary = $"{Str(item, "currency")} {min.GetDecimal().ToString("N0", CultureInfo.InvariantCulture)}"
                + (max is { } top ? $" – {top.ToString("N0", CultureInfo.InvariantCulture)}" : string.Empty)
                + (Str(item, "salaryPeriod") is { Length: > 0 } period ? $" / {period}" : string.Empty);
        }

        var jd = FetchText.BuildJd(
        [
            ("Location", restrictions.Length == 0 ? "Remote · Worldwide" : $"Remote · {string.Join(", ", restrictions)}"),
            ("Work model", "Remote"),
            ("Seniority", string.Join(", ", Strings(item, "seniority"))),
            ("Employment", Str(item, "employmentType")),
            ("Salary", salary.Trim()),
            ("Posted", FetchText.PostedFact(published)),
            ("Source", "Himalayas"),
        ], description);
        return new FetchedJob(
            FetchEngines.Himalayas,
            guid,
            company,
            title,
            guid,
            jd,
            Facts(true, published, location, description, null));
    }
}
