using System.Text.Json;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Flexis.Domain.MailCheck;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.MailCheck;

/// <summary>
/// Reads "applied" mails with the user's Mail Check AI key and stores the employer and job title they name, so the
/// Applications tab can match each mail to a profile sheet row. One small AI call per mail, once.
/// </summary>
public sealed class MailJobDetailsService
{
    /// <summary>"Applied" mails: the ones the Applications tab ties to rows as confirmations.</summary>
    public static readonly IReadOnlyCollection<string> Labels = ["applied"];

    /// <summary>Mails whose company and job are read, so the mail reader can show the application they belong to.</summary>
    public static readonly IReadOnlyCollection<string> ExtractLabels = ["applied", "assessment", "code", "aiinterview", "rejected"];

    private const int MaxBodyChars = 6000;

    private const string SystemPrompt = """
        You read one email that a job applicant received about a job they applied for: an application confirmation
        ("Thank you for applying"), an online assessment or coding challenge invitation (HackerRank, Codility,
        CodeSignal, TestGorilla…), an AI / one-way video interview invitation, or a rejection ("we decided not to move forward"). Return the hiring company and the
        job title it names.

        company:
        - The employer the person applied to, written the way that company writes its own name
          (keep words like "Health", "Labs", "AI" if they are part of the name; drop "Inc.", "LLC", "Ltd.").
        - NOT the applicant-tracking, assessment or job-board service that sent the mail: HackerRank, Codility,
          CodeSignal, TestGorilla, HireVue, Karat, Spark Hire, Willo, Greenhouse, Lever, Workday, iCIMS,
          Ashby, SmartRecruiters, Jobvite, Taleo, BambooHR, Workable, Breezy, JazzHR, Rippling, Dover, Indeed,
          LinkedIn, ZipRecruiter, Glassdoor, Wellfound, Dice, Hired, jobright, and similar.
        - For a staffing or recruiting agency hiring for a client, use the client's name if the mail names it,
          otherwise the agency's name.
        - Look at the sender name, the subject, the signature and the body. Use "" if no company is named.

        jobTitle: the job title exactly as written in the mail (without requisition numbers or locations), or "".

        Do not guess: only use names that appear in the email.
        """;

    private static readonly IReadOnlyDictionary<string, JsonElement> Schema = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>("""
        {
          "type": "object",
          "properties": {
            "company": { "type": "string" },
            "jobTitle": { "type": "string" }
          },
          "required": ["company", "jobTitle"],
          "additionalProperties": false
        }
        """)!;

    private readonly IMailCheckSettingsRepository _settings;
    private readonly IMailCheckProcessedMessageRepository _messages;
    private readonly MailBodyReader _bodies;
    private readonly AiKeyStore _aiKeys;
    private readonly IEnumerable<IAiJsonGateway> _gateways;
    private readonly AiUsageService _aiUsage;
    private readonly AiDailyLimitService _limits;
    private readonly ILogger<MailJobDetailsService> _logger;

    public MailJobDetailsService(
        IMailCheckSettingsRepository settings,
        IMailCheckProcessedMessageRepository messages,
        MailBodyReader bodies,
        AiKeyStore aiKeys,
        IEnumerable<IAiJsonGateway> gateways,
        AiUsageService aiUsage,
        AiDailyLimitService limits,
        ILogger<MailJobDetailsService> logger)
    {
        _settings = settings;
        _messages = messages;
        _bodies = bodies;
        _aiKeys = aiKeys;
        _gateways = gateways;
        _aiUsage = aiUsage;
        _limits = limits;
        _logger = logger;
    }

    public Task<IReadOnlyList<Guid>> ListUsersWithPendingAsync(CancellationToken cancellationToken)
    {
        return _messages.ListUsersWithPendingJobDetailsAsync(ExtractLabels, cancellationToken);
    }

    /// <summary>Extracts company / title for up to <paramref name="take"/> pending mails. Returns how many were done.</summary>
    public async Task<int> ExtractPendingAsync(Guid userId, int take, CancellationToken cancellationToken)
    {
        var settings = await _settings.GetByUserIdAsync(userId, cancellationToken);
        if (settings?.ApiKeyId is not { } apiKeyId)
        {
            return 0;
        }

        var pending = await _messages.ListPendingJobDetailsAsync(userId, ExtractLabels, take, cancellationToken);
        if (pending.Count == 0)
        {
            return 0;
        }

        var key = await _aiKeys.ResolveAsync(userId, apiKeyId, cancellationToken);
        var gateway = _gateways.FirstOrDefault(item => item.Provider == key.Provider);
        if (gateway is null)
        {
            return 0;
        }

        var done = 0;
        foreach (var message in pending)
        {
            try
            {
                await _limits.EnsureAvailableAsync(userId, apiKeyId, cancellationToken);
            }
            catch (ValidationFailedException)
            {
                break; // Daily AI limit reached: continue tomorrow.
            }

            var body = await _bodies.ReadAsync(userId, message.MailConnectionId, message.MessageId, MaxBodyChars, cancellationToken);
            var prompt = $"""
                From: {message.FromAddress}
                Subject: {message.Subject}
                Received: {message.ReceivedAt?.ToString("u") ?? "unknown"}

                {(body.Length > 0 ? body : message.Snippet)}
                """;
            try
            {
                var result = await gateway.GenerateJsonAsync(
                    new AiJsonRequest(key.Secret, settings.ActiveModel, SystemPrompt, prompt, Schema, 1000),
                    cancellationToken);
                await _aiUsage.RecordAsync(
                    new AiUsageRecord(
                        userId,
                        apiKeyId,
                        key.Provider,
                        settings.ActiveModel,
                        AiUsageFeatures.MailCheck,
                        "Find company in job mail",
                        null,
                        string.Empty,
                        message.Subject,
                        result.Usage.PromptTokens,
                        result.Usage.CompletionTokens),
                    cancellationToken);
                var (company, title) = Parse(result.Text);
                message.SetJobDetails(company, title, DateTimeOffset.UtcNow);
                await _messages.SaveChangesAsync(cancellationToken);
                done++;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // Leave it pending; the next tick tries again.
                _logger.LogWarning(exception, "Mail job details failed user={UserId} message={Id}", userId, message.Id);
                break;
            }
        }

        return done;
    }

    private static (string Company, string Title) Parse(string text)
    {
        var start = text.IndexOf('{');
        var end = text.LastIndexOf('}');
        if (start < 0 || end <= start)
        {
            return (string.Empty, string.Empty);
        }

        try
        {
            using var document = JsonDocument.Parse(text[start..(end + 1)]);
            var root = document.RootElement;
            static string Read(JsonElement root, string name) =>
                root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                    ? value.GetString()?.Trim() ?? string.Empty
                    : string.Empty;
            return (Read(root, "company"), Read(root, "jobTitle"));
        }
        catch (JsonException)
        {
            return (string.Empty, string.Empty);
        }
    }
}
