using System.Text.Json;
using System.Text.Json.Nodes;

namespace Flexis.Application.Resume;

/// <summary>
/// The resume JSON shape the Generic method expects back from the model (ResumeForge payload format),
/// as a JSON Schema for structured outputs and as an example for the prompt.
/// </summary>
public static class ResumeJsonFormat
{
    public static readonly IReadOnlyDictionary<string, JsonElement> Schema = BuildSchema();

    public const string Example = """
{
  "meta": { "target_company": "Acme Corp", "role": "Senior Software Engineer" },
  "basics": {
    "full_name": "Jane Doe",
    "headline": "Senior Software Engineer",
    "email": "jane@example.com",
    "phone": "+1 555 123 4567",
    "linkedin": "https://www.linkedin.com/in/janedoe",
    "location": "Austin, TX, USA",
    "summary": "Three to five sentences tailored to the job."
  },
  "experience": [
    {
      "company": "Previous Co",
      "position": "Software Engineer",
      "location": "Remote",
      "start_date": "2021-03",
      "end_date": "Present",
      "is_current": true,
      "highlights": ["Achievement with a measurable result.", "Another achievement."]
    }
  ],
  "skills": [ { "category": "Backend", "items": ["Python", "PostgreSQL"] } ],
  "education": [
    { "institution": "State University", "degree": "B.S.", "field_of_study": "Computer Science", "start_date": "2012", "end_date": "2016" }
  ],
  "certifications": [ { "name": "AWS Certified Developer", "issuer": "Amazon", "date": "2023-05" } ],
  "languages": [ { "language": "English", "proficiency": "Native" } ]
}
""";

    /// <summary>Placeholder for the job description in a profile prompt, e.g. <c>{${JD}$}</c>.</summary>
    public const string JdPlaceholder = "{${JD}$}";

    private static readonly (string Token, Func<ListingFields, string> Value)[] Placeholders =
    [
        ("{${JD}$}", JdBlock),
        ("{${COMPANY}$}", fields => fields.Company),
        ("{${POSITION}$}", fields => fields.Position),
        ("{${LINK}$}", fields => fields.Link),
    ];

    private sealed record ListingFields(string Company, string Position, string Link, string JobDescription);

    /// <summary>
    /// What <c>{${JD}$}</c> becomes: the company and position on labelled lines, then the job description, so the
    /// model can tell them apart.
    /// </summary>
    private static string JdBlock(ListingFields fields) =>
        $"Company: {Clean(fields.Company)}\nPosition: {Clean(fields.Position)}\n\nJob description:\n{fields.JobDescription}";

    /// <summary>True when the profile prompt carries its own JD placeholder and so its own instructions and output format.</summary>
    public static bool HasJdPlaceholder(string prompt) => prompt.Contains(JdPlaceholder, StringComparison.OrdinalIgnoreCase);

    /// <summary>
    /// Fills <c>{${JD}$}</c> (company, position, then the job description) and optional <c>{${COMPANY}$}</c>,
    /// <c>{${POSITION}$}</c>, <c>{${LINK}$}</c> (each value alone) in the
    /// profile prompt. Used as the whole request: Flexis adds no wrapper text and no output schema.
    /// </summary>
    public static string FillTemplate(string prompt, string company, string position, string link, string jobDescription)
    {
        var fields = new ListingFields(company.Trim(), position.Trim(), link.Trim(), jobDescription.Trim());
        var filled = prompt;
        foreach (var (token, value) in Placeholders)
        {
            filled = filled.Replace(token, value(fields), StringComparison.OrdinalIgnoreCase);
        }

        return filled;
    }

    /// <summary>System prompt used with a filled template, which itself holds every instruction.</summary>
    public const string TemplateSystemPrompt =
        "You generate resumes. Follow the user's instructions exactly and reply with the JSON they ask for.";

    public static string BuildUserPrompt(string company, string position, string link, string jobDescription)
    {
        return $"""
Write a resume tailored to this job posting, using the candidate details and instructions you were given.

Company: {Clean(company)}
Position: {Clean(position)}
Link: {Clean(link)}

<job_description>
{jobDescription.Trim()}
</job_description>

Reply with one JSON object only, no Markdown fences and no commentary, in exactly this shape:
{Example}

Rules for the JSON:
- Use empty strings or empty arrays for anything unknown. Never use null.
- Dates are ISO 8601 (YYYY-MM-DD, YYYY-MM, or YYYY). For the current role set "end_date" to "Present" and "is_current" to true.
- "meta.target_company" and "meta.role" are this posting's company and position.
- Each experience has achievement-focused "highlights" written for this job.
""";
    }

    private static string Clean(string value) => string.IsNullOrWhiteSpace(value) ? "(not given)" : value.Trim();

    private static IReadOnlyDictionary<string, JsonElement> BuildSchema()
    {
        static JsonObject Str() => new() { ["type"] = "string" };
        static JsonObject StrArray() => new() { ["type"] = "array", ["items"] = Str() };
        static JsonObject Obj(params (string Name, JsonNode Schema)[] properties)
        {
            var props = new JsonObject();
            var required = new JsonArray();
            foreach (var (name, schema) in properties)
            {
                props[name] = schema;
                required.Add(name);
            }

            return new JsonObject
            {
                ["type"] = "object",
                ["properties"] = props,
                ["required"] = required,
                ["additionalProperties"] = false
            };
        }

        static JsonObject ArrayOf(JsonObject item) => new() { ["type"] = "array", ["items"] = item };

        var root = Obj(
            ("meta", Obj(("target_company", Str()), ("role", Str()))),
            ("basics", Obj(
                ("full_name", Str()),
                ("headline", Str()),
                ("email", Str()),
                ("phone", Str()),
                ("linkedin", Str()),
                ("location", Str()),
                ("summary", Str()))),
            ("experience", ArrayOf(Obj(
                ("company", Str()),
                ("position", Str()),
                ("location", Str()),
                ("start_date", Str()),
                ("end_date", Str()),
                ("is_current", new JsonObject { ["type"] = "boolean" }),
                ("highlights", StrArray())))),
            ("skills", ArrayOf(Obj(("category", Str()), ("items", StrArray())))),
            ("education", ArrayOf(Obj(
                ("institution", Str()),
                ("degree", Str()),
                ("field_of_study", Str()),
                ("start_date", Str()),
                ("end_date", Str())))),
            ("certifications", ArrayOf(Obj(("name", Str()), ("issuer", Str()), ("date", Str())))),
            ("languages", ArrayOf(Obj(("language", Str()), ("proficiency", Str())))));
        return JsonSerializer.Deserialize<Dictionary<string, JsonElement>>(root.ToJsonString())!;
    }
}
