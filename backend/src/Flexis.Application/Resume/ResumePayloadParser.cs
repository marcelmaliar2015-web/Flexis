using System.Text.Json;
using Flexis.Application.Common;

namespace Flexis.Application.Resume;

/// <summary>
/// Reads a model reply into a <see cref="ResumeDocument"/>. Lenient like ResumeForge: missing fields become empty,
/// "null"/"None" strings are dropped, location may be a string or an object, and Markdown fences or text around the
/// JSON object are ignored.
/// </summary>
public static class ResumePayloadParser
{
    public static ResumeDocument Parse(string text)
    {
        var json = ExtractObject(text)
            ?? throw new ValidationFailedException("The model reply did not contain a JSON object.");
        JsonElement root;
        try
        {
            using var document = JsonDocument.Parse(json, new JsonDocumentOptions
            {
                AllowTrailingCommas = true,
                CommentHandling = JsonCommentHandling.Skip
            });
            root = document.RootElement.Clone();
        }
        catch (JsonException)
        {
            throw new ValidationFailedException("The model reply was not valid JSON.");
        }

        if (root.ValueKind != JsonValueKind.Object)
        {
            throw new ValidationFailedException("The model reply was not a JSON object.");
        }

        var meta = Obj(root, "meta");
        var basics = Obj(root, "basics");
        var result = new ResumeDocument(
            new ResumeMeta(Str(meta, "target_company"), Str(meta, "role")),
            new ResumeBasics(
                Str(basics, "full_name"),
                Str(basics, "headline"),
                Str(basics, "email"),
                Str(basics, "phone"),
                Str(basics, "linkedin"),
                Location(basics),
                Str(basics, "summary")),
            Items(root, "experience", item => new ResumeExperience(
                Str(item, "company"),
                Str(item, "position"),
                LocationValue(Prop(item, "location")),
                Str(item, "start_date"),
                Str(item, "end_date"),
                Bool(item, "is_current"),
                Strings(item, "highlights"))),
            Items(root, "skills", item => new ResumeSkillGroup(Str(item, "category"), Strings(item, "items"))),
            Items(root, "education", item => new ResumeEducation(
                Str(item, "institution"),
                Str(item, "degree"),
                Str(item, "field_of_study"),
                Str(item, "start_date"),
                Str(item, "end_date"))),
            Items(root, "certifications", item => new ResumeCertification(
                Str(item, "name"),
                Str(item, "issuer"),
                Str(item, "date"))),
            Items(root, "languages", item => new ResumeLanguage(Str(item, "language"), Str(item, "proficiency"))));

        if (result.Basics.FullName.Length == 0 && result.Experience.Count == 0)
        {
            throw new ValidationFailedException("The model reply had no name and no experience, so it is not a resume.");
        }

        return result;
    }

    private static string? ExtractObject(string text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return null;
        }

        var start = text.IndexOf('{');
        if (start < 0)
        {
            return null;
        }

        // Find the matching closing brace, respecting strings.
        var depth = 0;
        var inString = false;
        var escaped = false;
        for (var index = start; index < text.Length; index++)
        {
            var c = text[index];
            if (inString)
            {
                if (escaped)
                {
                    escaped = false;
                }
                else if (c == '\\')
                {
                    escaped = true;
                }
                else if (c == '"')
                {
                    inString = false;
                }

                continue;
            }

            if (c == '"')
            {
                inString = true;
            }
            else if (c == '{')
            {
                depth++;
            }
            else if (c == '}')
            {
                depth--;
                if (depth == 0)
                {
                    return text[start..(index + 1)];
                }
            }
        }

        return null;
    }

    private static JsonElement? Prop(JsonElement? element, string name)
    {
        if (element is not { ValueKind: JsonValueKind.Object } value)
        {
            return null;
        }

        foreach (var property in value.EnumerateObject())
        {
            if (string.Equals(property.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                return property.Value;
            }
        }

        return null;
    }

    private static JsonElement? Obj(JsonElement? element, string name)
    {
        return Prop(element, name) is { ValueKind: JsonValueKind.Object } value ? value : null;
    }

    private static string Str(JsonElement? element, string name) => Text(Prop(element, name));

    private static string Text(JsonElement? value)
    {
        var text = value?.ValueKind switch
        {
            JsonValueKind.String => value.Value.GetString() ?? string.Empty,
            JsonValueKind.Number => value.Value.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => string.Empty
        };
        text = text.Trim();
        return text.Equals("null", StringComparison.OrdinalIgnoreCase) || text.Equals("none", StringComparison.OrdinalIgnoreCase)
            ? string.Empty
            : text;
    }

    private static bool Bool(JsonElement? element, string name)
    {
        return Prop(element, name) switch
        {
            { ValueKind: JsonValueKind.True } => true,
            { ValueKind: JsonValueKind.String } value => bool.TryParse(value.GetString(), out var parsed) && parsed,
            _ => false
        };
    }

    private static IReadOnlyList<string> Strings(JsonElement? element, string name)
    {
        if (Prop(element, name) is not { ValueKind: JsonValueKind.Array } array)
        {
            return [];
        }

        return array.EnumerateArray().Select(item => Text(item)).Where(item => item.Length > 0).ToList();
    }

    private static IReadOnlyList<T> Items<T>(JsonElement element, string name, Func<JsonElement, T> map)
    {
        if (Prop(element, name) is not { ValueKind: JsonValueKind.Array } array)
        {
            return [];
        }

        return array.EnumerateArray().Where(item => item.ValueKind == JsonValueKind.Object).Select(map).ToList();
    }

    private static string Location(JsonElement? basics)
    {
        var location = LocationValue(Prop(basics, "location"));
        if (location.Length > 0)
        {
            return location;
        }

        return string.Join(", ", new[] { Str(basics, "city"), Str(basics, "state") is { Length: > 0 } s ? s : Str(basics, "region"), Str(basics, "country") }
            .Where(part => part.Length > 0));
    }

    private static string LocationValue(JsonElement? value)
    {
        if (value is { ValueKind: JsonValueKind.Object } obj)
        {
            var state = Str(obj, "state");
            if (state.Length == 0)
            {
                state = Str(obj, "region");
            }

            return string.Join(", ", new[] { Str(obj, "city"), state, Str(obj, "country") }.Where(part => part.Length > 0));
        }

        return Text(value);
    }
}
