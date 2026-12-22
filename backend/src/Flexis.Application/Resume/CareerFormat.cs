using System.Text;
using System.Text.Json;
using Flexis.Application.Common;

namespace Flexis.Application.Resume;

/// <summary>One career entry from the Two step method's first reply.</summary>
public sealed record CareerEntry(string Company, string StartDate, string EndDate, string Role, string Description);

/// <summary>
/// Two step method, step 1: the career list the first prompt returns, how it is read leniently, and how it is
/// written as text for <c>{${Career}$}</c> in the second prompt.
/// </summary>
public static class CareerFormat
{
    /// <summary>Placeholder for the career text in the step 2 prompt (matched without regard to case).</summary>
    public const string CareerPlaceholder = "{${Career}$}";

    public const string Example = """
{
  "career": [
    {
      "company": "string | null",
      "start_date": "string | null",
      "end_date": "string | null",
      "role": "string | null",
      "description": "string | null"
    }
  ]
}
""";

    /// <summary>
    /// System prompt for step 1. The user's prompt holds the instructions; this only pins the reply format so the
    /// career can be read even if the prompt does not spell it out.
    /// </summary>
    public static readonly string SystemPrompt = $"""
You write a candidate's career history for a job posting. Follow the user's instructions exactly.
Reply with one JSON object only, no Markdown fences and no commentary, in this shape:
{Example}
""";

    public static bool HasCareerPlaceholder(string prompt) =>
        prompt.Contains(CareerPlaceholder, StringComparison.OrdinalIgnoreCase);

    /// <summary>Replaces <c>{${Career}$}</c> (any case) with the career text.</summary>
    public static string FillCareer(string prompt, string careerText) =>
        prompt.Replace(CareerPlaceholder, careerText, StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Reads the career list from a model reply: Markdown fences and text around the JSON are ignored, the root can be
    /// <c>{"career": [...]}</c> or a bare array, nulls become empty, and the <c>end_data</c> spelling is accepted.
    /// </summary>
    public static IReadOnlyList<CareerEntry> Parse(string reply)
    {
        var json = ExtractJson(reply ?? string.Empty)
            ?? throw new ValidationFailedException("Step 1 reply has no JSON career list. Check that the first prompt asks for the career JSON.");
        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(json, new JsonDocumentOptions { AllowTrailingCommas = true, CommentHandling = JsonCommentHandling.Skip });
        }
        catch (JsonException)
        {
            throw new ValidationFailedException("Step 1 reply is not valid JSON. Try again, or pick another model.");
        }

        using (document)
        {
            var list = FindCareerArray(document.RootElement)
                ?? throw new ValidationFailedException("Step 1 reply has no \"career\" list.");
            var entries = list.EnumerateArray()
                .Where(item => item.ValueKind == JsonValueKind.Object)
                .Select(item => new CareerEntry(
                    Text(item, "company", "employer", "organization"),
                    Text(item, "start_date", "startDate", "start"),
                    Text(item, "end_date", "end_data", "endDate", "end"),
                    Text(item, "role", "position", "title"),
                    Text(item, "description", "summary", "highlights", "details")))
                .Where(entry => entry.Company.Length > 0 || entry.Role.Length > 0 || entry.Description.Length > 0)
                .ToArray();
            if (entries.Length == 0)
            {
                throw new ValidationFailedException("Step 1 reply has an empty career list.");
            }

            return entries;
        }
    }

    /// <summary>Career as plain labelled text, one block per entry, for the step 2 prompt.</summary>
    public static string ToText(IReadOnlyList<CareerEntry> entries)
    {
        var text = new StringBuilder();
        for (var index = 0; index < entries.Count; index++)
        {
            var entry = entries[index];
            if (index > 0)
            {
                text.AppendLine();
            }

            text.AppendLine($"Career {index + 1}");
            text.AppendLine($"Company: {OrUnknown(entry.Company)}");
            text.AppendLine($"Role: {OrUnknown(entry.Role)}");
            var dates = (entry.StartDate, entry.EndDate) switch
            {
                ("", "") => "Not given",
                (var start, "") => $"{start} - Present",
                ("", var end) => $"Until {end}",
                var (start, end) => $"{start} - {end}"
            };
            text.AppendLine($"Dates: {dates}");
            text.AppendLine("Description:");
            text.AppendLine(entry.Description.Length > 0 ? entry.Description : "Not given");
        }

        return text.ToString().TrimEnd();
    }

    private static string OrUnknown(string value) => value.Length > 0 ? value : "Not given";

    private static JsonElement? FindCareerArray(JsonElement root)
    {
        if (root.ValueKind == JsonValueKind.Array)
        {
            return root;
        }

        if (root.ValueKind != JsonValueKind.Object)
        {
            return null;
        }

        foreach (var property in root.EnumerateObject())
        {
            if (property.Value.ValueKind == JsonValueKind.Array
                && (property.Name.Equals("career", StringComparison.OrdinalIgnoreCase)
                    || property.Name.Equals("careers", StringComparison.OrdinalIgnoreCase)
                    || property.Name.Equals("experience", StringComparison.OrdinalIgnoreCase)))
            {
                return property.Value;
            }
        }

        return null;
    }

    private static string Text(JsonElement item, params string[] names)
    {
        foreach (var property in item.EnumerateObject())
        {
            if (!names.Any(name => property.Name.Equals(name, StringComparison.OrdinalIgnoreCase)))
            {
                continue;
            }

            var value = property.Value;
            var text = value.ValueKind switch
            {
                JsonValueKind.String => value.GetString() ?? string.Empty,
                JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False => value.GetRawText(),
                // A description written as a list of bullets becomes one bullet per line.
                JsonValueKind.Array => string.Join(
                    Environment.NewLine,
                    value.EnumerateArray()
                        .Select(part => part.ValueKind == JsonValueKind.String ? part.GetString() : part.GetRawText())
                        .Where(part => !string.IsNullOrWhiteSpace(part))
                        .Select(part => $"- {part!.Trim()}")),
                _ => string.Empty
            };
            if (text.Trim().Length > 0)
            {
                return text.Trim();
            }
        }

        return string.Empty;
    }

    private static string? ExtractJson(string reply)
    {
        var start = reply.IndexOfAny(['{', '[']);
        if (start < 0)
        {
            return null;
        }

        var close = reply[start] == '{' ? '}' : ']';
        var end = reply.LastIndexOf(close);
        return end > start ? reply[start..(end + 1)] : null;
    }
}
