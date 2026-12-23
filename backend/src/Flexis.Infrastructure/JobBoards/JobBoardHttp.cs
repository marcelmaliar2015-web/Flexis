using System.Net;
using System.Text.Json;
using Flexis.Application.JobApplication.Fetch;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>Shared GET-JSON helper for the public job board APIs.</summary>
internal static class JobBoardHttp
{
    public const string UserAgent = "Flexis-JobFetch/1.0";

    public static void Configure(HttpClient http)
    {
        http.Timeout = TimeSpan.FromSeconds(40);
        if (!http.DefaultRequestHeaders.UserAgent.Any())
        {
            http.DefaultRequestHeaders.TryAddWithoutValidation("User-Agent", UserAgent);
        }

        http.DefaultRequestHeaders.TryAddWithoutValidation("Accept", "application/json");
    }

    public static async Task<JsonDocument> GetAsync(HttpClient http, string provider, string url, CancellationToken cancellationToken)
    {
        using var response = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            throw new JobBoardException($"{provider} returned not found.", notFound: true);
        }

        if (!response.IsSuccessStatusCode)
        {
            var code = (int)response.StatusCode;
            throw new JobBoardException(
                $"{provider} answered HTTP {code}.",
                limited: response.StatusCode is HttpStatusCode.TooManyRequests or HttpStatusCode.Forbidden || code >= 500);
        }

        await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
        try
        {
            return await JsonDocument.ParseAsync(stream, default, cancellationToken);
        }
        catch (JsonException)
        {
            throw new JobBoardException($"{provider} sent something that is not JSON.");
        }
    }

    public static string Str(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object
        && element.TryGetProperty(name, out var value)
        && value.ValueKind == JsonValueKind.String
            ? (value.GetString() ?? string.Empty).Replace('\u00a0', ' ').Trim()
            : string.Empty;

    public static IEnumerable<string> Strings(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Object || !element.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.Array)
        {
            yield break;
        }

        foreach (var item in value.EnumerateArray())
        {
            if (item.ValueKind == JsonValueKind.String && item.GetString() is { Length: > 0 } text)
            {
                yield return text.Trim();
            }
        }
    }

    public static JsonElement Obj(JsonElement element, string name) =>
        element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var value) ? value : default;

    public static DateTimeOffset? Date(string text) =>
        DateTimeOffset.TryParse(text, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal, out var value)
            ? value.ToUniversalTime()
            : null;

    public static bool MentionsRemote(string text) =>
        text.Contains("remote", StringComparison.OrdinalIgnoreCase)
        || text.Contains("anywhere", StringComparison.OrdinalIgnoreCase)
        || text.Contains("work from home", StringComparison.OrdinalIgnoreCase)
        || text.Contains("distributed", StringComparison.OrdinalIgnoreCase);

    /// <summary>Facts read from the description, as a FetchedJobFacts.</summary>
    public static FetchedJobFacts Facts(bool remote, DateTimeOffset? published, FetchLocation location, string text, string? language)
    {
        var (clearance, citizen, noSponsor, workAuth) = FetchText.InferFacts(text);
        return new FetchedJobFacts(remote, published, [], clearance, citizen, workAuth, noSponsor, location, string.IsNullOrWhiteSpace(language) ? null : language);
    }
}
