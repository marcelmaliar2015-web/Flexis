using System.Text.RegularExpressions;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>
/// Dedup keys shared by every engine: normalized links, canonical ATS job ids (so the same posting found by two
/// engines matches), company and role keys, and ATS board detection from a link.
/// </summary>
public static partial class FetchKeys
{
    [GeneratedRegex(@"[?&]gh_jid=(\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex GreenhouseJidPattern();

    [GeneratedRegex(@"greenhouse\.io/(?:[^?#]*/)?jobs/(\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex GreenhouseJobPattern();

    /// <summary>Greenhouse-hosted application page: embed/job_app?for=board&amp;token=123.</summary>
    [GeneratedRegex(@"greenhouse\.io/embed/job_app\?[^#]*?\btoken=(\d+)", RegexOptions.IgnoreCase)]
    private static partial Regex GreenhouseEmbedPattern();

    [GeneratedRegex(@"lever\.co/[^/?#]+/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOptions.IgnoreCase)]
    private static partial Regex LeverJobPattern();

    [GeneratedRegex(@"ashbyhq\.com/[^/?#]+/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})", RegexOptions.IgnoreCase)]
    private static partial Regex AshbyJobPattern();

    [GeneratedRegex(@"(?:^|//)(?:job-boards|boards)(?:\.eu)?\.greenhouse\.io/(?:embed/job_app\?for=)?([A-Za-z0-9_-]+)", RegexOptions.IgnoreCase)]
    private static partial Regex GreenhouseBoardPattern();

    [GeneratedRegex(@"boards-api\.greenhouse\.io/v1/boards/([A-Za-z0-9_-]+)", RegexOptions.IgnoreCase)]
    private static partial Regex GreenhouseApiPattern();

    [GeneratedRegex(@"(?:^|//)jobs\.lever\.co/([A-Za-z0-9_.-]+)", RegexOptions.IgnoreCase)]
    private static partial Regex LeverBoardPattern();

    [GeneratedRegex(@"(?:^|//)jobs\.ashbyhq\.com/([^/?#]+)", RegexOptions.IgnoreCase)]
    private static partial Regex AshbyBoardPattern();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    [GeneratedRegex(@"[,.]?\s+\b(inc|incorporated|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|gmbh|s\.?a|plc|pbc|bv|ag|pty)\.?$", RegexOptions.IgnoreCase)]
    private static partial Regex CompanySuffix();

    [GeneratedRegex(@"\s*(?:[-–—|,]\s*|\()\s*(remote|fully remote|remote[^)]*|us|usa|u\.s\.|united states|latam|anywhere|worldwide)\s*\)?\s*$", RegexOptions.IgnoreCase)]
    private static partial Regex TitleLocationSuffix();

    /// <summary>Normalized link: no fragment, no tracking parameters, no trailing slash, lower case.</summary>
    public static string? LinkKey(string? link)
    {
        var text = (link ?? string.Empty).Trim();
        if (text.Length == 0)
        {
            return null;
        }

        var hash = text.IndexOf('#');
        if (hash >= 0)
        {
            text = text[..hash];
        }

        var query = text.IndexOf('?');
        if (query >= 0)
        {
            var kept = text[(query + 1)..]
                .Split('&', StringSplitOptions.RemoveEmptyEntries)
                .Where(part => !IsTrackingParameter(part))
                .ToArray();
            var path = text[..query].TrimEnd('/');
            text = kept.Length > 0 ? $"{path}?{string.Join('&', kept)}" : path;
        }

        return text.TrimEnd('/').ToLowerInvariant();
    }

    private static bool IsTrackingParameter(string part)
    {
        var name = part.Split('=')[0].ToLowerInvariant();
        return name.StartsWith("utm_", StringComparison.Ordinal)
            || name is "gh_src" or "ref" or "source" or "src" or "lever-source" or "lever-origin";
    }

    /// <summary>"greenhouse:123", "lever:uuid", "ashby:uuid" for ATS postings, else null.</summary>
    public static string? CanonicalKey(string? link)
    {
        var text = link ?? string.Empty;
        if (text.Length == 0)
        {
            return null;
        }

        if (GreenhouseJidPattern().Match(text) is { Success: true } jid)
        {
            return $"greenhouse:{jid.Groups[1].Value}";
        }

        if (GreenhouseEmbedPattern().Match(text) is { Success: true } embed)
        {
            return $"greenhouse:{embed.Groups[1].Value}";
        }

        if (GreenhouseJobPattern().Match(text) is { Success: true } greenhouse)
        {
            return $"greenhouse:{greenhouse.Groups[1].Value}";
        }

        if (LeverJobPattern().Match(text) is { Success: true } lever)
        {
            return $"lever:{lever.Groups[1].Value.ToLowerInvariant()}";
        }

        if (AshbyJobPattern().Match(text) is { Success: true } ashby)
        {
            return $"ashby:{ashby.Groups[1].Value.ToLowerInvariant()}";
        }

        return null;
    }

    /// <summary>All link-based keys of a job (normalized link and canonical ATS key).</summary>
    public static IEnumerable<string> LinkKeys(string? link)
    {
        if (LinkKey(link) is { } key)
        {
            yield return key;
        }

        if (CanonicalKey(link) is { } canonical)
        {
            yield return canonical;
        }
    }

    public static string CompanyKey(string? company)
    {
        var text = Whitespace().Replace((company ?? string.Empty).Trim().ToLowerInvariant(), " ");
        for (var pass = 0; pass < 2; pass++)
        {
            text = CompanySuffix().Replace(text, string.Empty).Trim().TrimEnd(',', '.').Trim();
        }

        return text;
    }

    public static string TitleKey(string? title)
    {
        var text = Whitespace().Replace((title ?? string.Empty).Trim().ToLowerInvariant(), " ");
        for (var pass = 0; pass < 2; pass++)
        {
            text = TitleLocationSuffix().Replace(text, string.Empty).Trim();
        }

        return text;
    }

    public static string RoleKey(string? company, string? position) => $"{CompanyKey(company)}|{TitleKey(position)}";

    /// <summary>Detects the company board a link belongs to (Greenhouse, Lever or Ashby).</summary>
    public static (string Provider, string Token)? Board(string? link)
    {
        var text = (link ?? string.Empty).Trim();
        if (text.Length == 0)
        {
            return null;
        }

        if ((GreenhouseApiPattern().Match(text) is { Success: true } api ? api : GreenhouseBoardPattern().Match(text)) is { Success: true } greenhouse)
        {
            var token = greenhouse.Groups[1].Value.ToLowerInvariant();
            return token is "embed" or "v1" ? null : ("greenhouse", token);
        }

        if (LeverBoardPattern().Match(text) is { Success: true } lever)
        {
            return ("lever", lever.Groups[1].Value.ToLowerInvariant());
        }

        if (AshbyBoardPattern().Match(text) is { Success: true } ashby)
        {
            var token = Uri.UnescapeDataString(ashby.Groups[1].Value).Trim();
            return token.Length == 0 || token.Equals("api", StringComparison.OrdinalIgnoreCase) ? null : ("ashby", token);
        }

        return null;
    }
}
