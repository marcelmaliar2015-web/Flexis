using System.Text.RegularExpressions;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.Assistant;

/// <summary>What the smart search input means.</summary>
public sealed record AssistantParsedQuery(
    string Kind,
    string Raw,
    string? Text,
    int? IdNumber,
    string? Link,
    string? Company,
    string? Position,
    string? Status,
    string? Profile,
    string? Source)
{
    public static readonly AssistantParsedQuery Empty = new("empty", string.Empty, null, null, null, null, null, null, null, null);

    public bool IsEmpty => Kind == "empty";

    public AssistantQueryDto ToDto() => new(
        Kind,
        Raw,
        IdNumber is { } number ? JobListingIdentity.FormatCode(number) : null,
        Link,
        Company,
        Position,
        Status,
        Profile);
}

/// <summary>
/// Reads the one smart input of the Search tab (ADR 062): a job ID (FX-00123, fx123, #123) searches IDs, a link
/// searches the Link column, <c>field:value</c> pairs (company:, position:/title:/role:, status:, profile:,
/// source:, id:) filter fields, anything else is free text across company, position and JD.
/// </summary>
public static class AssistantQueryParser
{
    public const int MaxQueryLength = 400;

    private static readonly Regex FieldToken = new(
        "(?<![\\w])(?<key>company|co|position|title|role|status|profile|source|id)\\s*:\\s*(?:\"(?<quoted>[^\"]*)\"|(?<bare>[^\\s\"]+))",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex IdPattern = new(
        "^(?:fx[-\\s_]?|#)\\s*\\d{1,7}$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex UrlPattern = new(
        "^(?:https?://|www\\.)\\S+$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    // host.tld/path without a scheme (boards.greenhouse.io/stripe/jobs/1).
    private static readonly Regex BareLinkPattern = new(
        "^[a-z0-9-]+(?:\\.[a-z0-9-]+)+/\\S*$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static AssistantParsedQuery Parse(string? input)
    {
        var raw = Collapse(input);
        if (raw.Length == 0)
        {
            return AssistantParsedQuery.Empty;
        }

        if (raw.Length > MaxQueryLength)
        {
            raw = raw[..MaxQueryLength];
        }

        string? company = null, position = null, status = null, profile = null, source = null;
        int? id = null;
        var rest = FieldToken.Replace(raw, match =>
        {
            var value = match.Groups["quoted"].Success ? match.Groups["quoted"].Value : match.Groups["bare"].Value;
            value = value.Trim();
            if (value.Length == 0)
            {
                return " ";
            }

            switch (match.Groups["key"].Value.ToLowerInvariant())
            {
                case "company" or "co":
                    company = value;
                    break;
                case "position" or "title" or "role":
                    position = value;
                    break;
                case "status":
                    status = value;
                    break;
                case "profile":
                    profile = value;
                    break;
                case "source":
                    source = NormalizeSource(value);
                    break;
                case "id":
                    id = JobListingIdentity.ParseCode(value);
                    break;
            }

            return " ";
        });
        rest = Collapse(rest);
        var hasFields = company is not null || position is not null || status is not null || profile is not null
            || source is not null || id is not null;

        if (rest.Length > 0 && IdPattern.IsMatch(rest) && JobListingIdentity.ParseCode(rest.TrimStart('#')) is { } number)
        {
            return new AssistantParsedQuery("id", raw, null, number, null, company, position, status, profile, source);
        }

        if (rest.Length > 0 && !rest.Contains(' ') && (UrlPattern.IsMatch(rest) || BareLinkPattern.IsMatch(rest)))
        {
            return new AssistantParsedQuery("link", raw, null, id, rest, company, position, status, profile, source);
        }

        if (rest.Length > 0)
        {
            return new AssistantParsedQuery("text", raw, rest, id, null, company, position, status, profile, source);
        }

        if (id is not null)
        {
            return new AssistantParsedQuery("id", raw, null, id, null, company, position, status, profile, source);
        }

        return hasFields
            ? new AssistantParsedQuery("fields", raw, null, null, null, company, position, status, profile, source)
            : AssistantParsedQuery.Empty;
    }

    /// <summary>profile | archive | search-base, or null for anything else.</summary>
    public static string? NormalizeSource(string? value)
    {
        return value?.Trim().ToLowerInvariant() switch
        {
            "profile" or "profiles" or "main" => "profile",
            "archive" or "archives" or "archived" or "profile-archive" => "archive",
            "search-base" or "searchbase" or "base" or "search" => "search-base",
            _ => null
        };
    }

    private static string Collapse(string? value)
    {
        return Regex.Replace(value ?? string.Empty, "\\s+", " ").Trim();
    }
}
