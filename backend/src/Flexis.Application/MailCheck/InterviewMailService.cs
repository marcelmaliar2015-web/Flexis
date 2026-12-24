using System.Globalization;
using System.Text.Json;
using Flexis.Application.Ai;
using Flexis.Application.Common;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.MailCheck;

/// <summary>
/// Turns every mail Mail Check labelled "scheduled" into an interview suggestion on Job Application → Interviews,
/// and reads the company, role, interview name and time from it with the user's Mail Check AI key (one small call
/// per mail, once). Without a key the suggestion still appears, with blank details.
/// </summary>
public sealed class InterviewMailService
{
    public static readonly IReadOnlyCollection<string> Labels = ["scheduled"];

    private const int MaxBodyChars = 6000;

    private const string SystemPrompt = """
        You read one email a job applicant received that schedules or confirms a live interview. Return:

        company: the hiring company, written the way it writes its own name (drop "Inc.", "LLC", "Ltd."). NOT the
          scheduling or applicant-tracking service (Greenhouse, Lever, Workday, Ashby, GoodTime, Calendly, Cronofy,
          Gem, ModernLoop, Paradox, Zoom, Teams…). Look through the whole mail for it: the greeting and sign-off,
          the signature, the calendar invitation's title, description and organizer, and the company's domain in
          links or addresses. For an agency hiring for a client, the client if named. If the body names no
          company but the sender writes from the employer's own domain (not an agency, job board or free mail),
          use that employer's name. "" otherwise.
        jobTitle: the job title as written, or "".
        interviewTitle: a short name for this interview, for example "Phone screen with recruiter",
          "Technical interview", "Onsite – final round". "" if unclear.
        start: the interview's start as local date and time "YYYY-MM-DDTHH:MM" exactly as the mail states it,
          or "" if the mail gives no specific date and time (for example it only asks for availability).
          Resolve relative days ("tomorrow", "Monday") from the Received date.
        timeZone: the time zone the mail states for that time, as an IANA name ("America/New_York"), a UTC
          offset ("-05:00"), or an abbreviation ("ET", "PST"); "" if none is stated.
        durationMinutes: the interview length in minutes if stated (or from start and end times), else 0.

        Do not guess: only use what the email says.
        """;

    private static readonly IReadOnlyDictionary<string, JsonElement> Schema = JsonSerializer.Deserialize<Dictionary<string, JsonElement>>("""
        {
          "type": "object",
          "properties": {
            "company": { "type": "string" },
            "jobTitle": { "type": "string" },
            "interviewTitle": { "type": "string" },
            "start": { "type": "string" },
            "timeZone": { "type": "string" },
            "durationMinutes": { "type": "integer" }
          },
          "required": ["company", "jobTitle", "interviewTitle", "start", "timeZone", "durationMinutes"],
          "additionalProperties": false
        }
        """)!;

    private static readonly IReadOnlyDictionary<string, string> Abbreviations = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["ET"] = "America/New_York", ["EST"] = "America/New_York", ["EDT"] = "America/New_York", ["Eastern"] = "America/New_York",
        ["CT"] = "America/Chicago", ["CST"] = "America/Chicago", ["CDT"] = "America/Chicago", ["Central"] = "America/Chicago",
        ["MT"] = "America/Denver", ["MST"] = "America/Denver", ["MDT"] = "America/Denver", ["Mountain"] = "America/Denver",
        ["PT"] = "America/Los_Angeles", ["PST"] = "America/Los_Angeles", ["PDT"] = "America/Los_Angeles", ["Pacific"] = "America/Los_Angeles",
        ["BRT"] = "America/Sao_Paulo", ["GMT"] = "Etc/UTC", ["UTC"] = "Etc/UTC", ["BST"] = "Europe/London",
        ["CET"] = "Europe/Paris", ["CEST"] = "Europe/Paris", ["IST"] = "Asia/Kolkata"
    };

    private readonly IMailCheckSettingsRepository _settings;
    private readonly IMailCheckProcessedMessageRepository _messages;
    private readonly IJobInterviewRepository _interviews;
    private readonly Flexis.Application.Groups.IGroupRepository _groups;
    private readonly MailBodyReader _bodies;
    private readonly AiKeyStore _aiKeys;
    private readonly IEnumerable<IAiJsonGateway> _gateways;
    private readonly AiUsageService _aiUsage;
    private readonly AiDailyLimitService _limits;
    private readonly ILogger<InterviewMailService> _logger;
    private readonly Flexis.Application.JobApplication.JobListingProjectionService _projections;

    public InterviewMailService(
        IMailCheckSettingsRepository settings,
        IMailCheckProcessedMessageRepository messages,
        IJobInterviewRepository interviews,
        Flexis.Application.Groups.IGroupRepository groups,
        MailBodyReader bodies,
        AiKeyStore aiKeys,
        IEnumerable<IAiJsonGateway> gateways,
        AiUsageService aiUsage,
        AiDailyLimitService limits,
        ILogger<InterviewMailService> logger,
        Flexis.Application.JobApplication.JobListingProjectionService projections)
    {
        _projections = projections;
        _settings = settings;
        _messages = messages;
        _interviews = interviews;
        _groups = groups;
        _bodies = bodies;
        _aiKeys = aiKeys;
        _gateways = gateways;
        _aiUsage = aiUsage;
        _limits = limits;
        _logger = logger;
    }

    /// <summary>Adds suggestions for new "scheduled" mails, then reads up to <paramref name="take"/> of them.
    /// Returns how many were read.</summary>
    public async Task<int> ProcessAsync(Guid userId, int take, CancellationToken cancellationToken)
    {
        var suggestions = (await _interviews.ListSuggestionsAsync(userId, cancellationToken)).ToList();
        var known = suggestions.Select(item => (item.MailConnectionId, item.MessageId)).ToHashSet();
        var now = DateTimeOffset.UtcNow;
        var added = 0;
        var mails = await _messages.ListByLabelsAsync(userId, Labels, cancellationToken);
        var snippets = mails
            .GroupBy(mail => (mail.MailConnectionId, mail.MessageId))
            .ToDictionary(group => group.Key, group => group.First().Snippet);
        foreach (var mail in mails)
        {
            if (known.Add((mail.MailConnectionId, mail.MessageId)))
            {
                var suggestion = JobInterviewSuggestion.Create(
                    userId, mail.MailConnectionId, mail.MessageId, mail.Subject, mail.FromAddress, mail.ReceivedAt ?? mail.ProcessedAt, now);
                await _interviews.AddSuggestionAsync(suggestion, cancellationToken);
                suggestions.Add(suggestion);
                added++;
            }
        }

        if (added > 0)
        {
            await _interviews.SaveChangesAsync(cancellationToken);
            _logger.LogInformation("Interview suggestions: {Count} new from scheduled mail user={UserId}", added, userId);
        }

        var unread = suggestions
            .Where(item => !item.Read && item.State == JobInterviewSuggestionState.Pending)
            .OrderBy(item => item.ReceivedAt)
            .Take(take)
            .ToList();
        if (unread.Count == 0)
        {
            return 0;
        }

        var sheetRows = await SheetRowsAsync(userId, cancellationToken);
        var settings = await _settings.GetByUserIdAsync(userId, cancellationToken);
        var key = settings?.ApiKeyId is { } keyId ? await _aiKeys.ResolveAsync(userId, keyId, cancellationToken) : null;
        var gateway = key is null ? null : _gateways.FirstOrDefault(item => item.Provider == key.Provider);
        if (settings?.ApiKeyId is not { } apiKeyId || key is null || gateway is null)
        {
            // No Mail Check key: still offer the mail, the user fills in the details.
            foreach (var suggestion in unread)
            {
                var read = await _bodies.ReadMailAsync(userId, suggestion.MailConnectionId, suggestion.MessageId, MaxBodyChars, cancellationToken);
                var invite = InviteTime(read.Invitation);
                var found = MailCompanyFinder.Find(suggestion.Subject, read.Text, read.Invitation?.Organizer?.Email, string.Empty, sheetRows);
                suggestion.SetDetails(found, string.Empty, string.Empty, invite?.Start, invite?.DurationMinutes);
            }

            await _interviews.SaveChangesAsync(cancellationToken);
            return unread.Count;
        }

        // The group's time zone (ADR 061; before groups this was the owner's).
        var group = await _groups.GetAsync(userId, cancellationToken);
        var userZone = FindZone(group?.TimeZoneId) ?? TimeZoneInfo.Utc;
        var done = 0;
        foreach (var suggestion in unread)
        {
            try
            {
                await _limits.EnsureAvailableAsync(userId, apiKeyId, cancellationToken);
            }
            catch (ValidationFailedException)
            {
                break; // Daily AI limit reached: continue tomorrow.
            }

            var read = await _bodies.ReadMailAsync(userId, suggestion.MailConnectionId, suggestion.MessageId, MaxBodyChars, cancellationToken);
            var body = read.Text;
            var invite = InviteTime(read.Invitation);
            var received = suggestion.ReceivedAt is { } at ? TimeZoneInfo.ConvertTime(at, userZone) : (DateTimeOffset?)null;
            var prompt = $"""
                From: {suggestion.FromAddress}
                Subject: {suggestion.Subject}
                Received: {received?.ToString("yyyy-MM-dd HH:mm (dddd)", CultureInfo.InvariantCulture) ?? "unknown"} in the reader's time zone {userZone.Id}

                {(body.Length > 0 ? body : snippets.GetValueOrDefault((suggestion.MailConnectionId, suggestion.MessageId)) ?? string.Empty)}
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
                        "Read interview time from scheduled mail",
                        null,
                        string.Empty,
                        suggestion.Subject,
                        result.Usage.PromptTokens,
                        result.Usage.CompletionTokens),
                    cancellationToken);
                var parsed = Parse(result.Text);
                var company = CheckCompany(parsed.Company, parsed.JobTitle, suggestion.Subject, read, sheetRows);
                // A calendar invitation's time is exact; the AI's reading of the text is the fallback.
                suggestion.SetDetails(
                    company,
                    parsed.JobTitle,
                    parsed.InterviewTitle,
                    invite?.Start ?? ToInstant(parsed.Start, parsed.TimeZone, userZone),
                    invite is { } exact ? exact.DurationMinutes : parsed.DurationMinutes);
                await _interviews.SaveChangesAsync(cancellationToken);
                done++;
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // Leave it unread; the next tick tries again.
                _logger.LogWarning(exception, "Interview mail read failed user={UserId} suggestion={Id}", userId, suggestion.Id);
                break;
            }
        }

        return done;
    }

    /// <summary>The company to keep: the AI's reading when it names one of the user's applications; otherwise the
    /// application company the mail itself names (subject, text, invitation, organizer domain), which catches mails
    /// sent through scheduling services where the AI found no company or took the service for it.</summary>
    public static string CheckCompany(
        string aiCompany,
        string jobTitle,
        string subject,
        MailBodyRead read,
        IReadOnlyList<MailCompanyFinder.SheetRow> rows)
    {
        if (aiCompany.Trim().Length > 0
            && rows.Any(row => Flexis.Application.JobApplication.ApplicationCompanyMatcher.Compare(aiCompany, row.Company)
                != Flexis.Application.JobApplication.CompanyMatchKind.None))
        {
            return aiCompany;
        }

        var found = MailCompanyFinder.Find(subject, read.Text, read.Invitation?.Organizer?.Email, jobTitle, rows);
        if (found.Length == 0)
        {
            found = MailCompanyFinder.ByExactTitle(jobTitle, rows);
        }

        return found.Length > 0 ? found : aiCompany;
    }

    private async Task<IReadOnlyList<MailCompanyFinder.SheetRow>> SheetRowsAsync(Guid userId, CancellationToken cancellationToken)
    {
        return (await _projections.ListByUserAsync(userId, cancellationToken))
            .Where(row => row.ProfileId is not null
                && (row.Source == Flexis.Domain.JobApplication.JobListingProjectionSources.ProfileMain
                    || row.Source == Flexis.Domain.JobApplication.JobListingProjectionSources.ProfileArchive))
            .Select(row => new MailCompanyFinder.SheetRow(row.CompanyName, row.Position))
            .ToList();
    }

    /// <summary>The start and length of a timed meeting request; null for cancellations, replies, all-day events and
    /// invitations without a start.</summary>
    public static (DateTimeOffset Start, int? DurationMinutes)? InviteTime(MailInvitation? invitation)
    {
        if (invitation is not { Start: { } start, AllDay: false }
            || invitation.Method is MailInvitationMethods.Cancel or MailInvitationMethods.Reply)
        {
            return null;
        }

        int? minutes = invitation.End is { } end && end > start ? (int)Math.Round((end - start).TotalMinutes) : null;
        return (start, minutes);
    }

    /// <summary>"2026-12-23T14:00" in the stated zone (or the user's) → an instant; null when unreadable.</summary>
    internal static DateTimeOffset? ToInstant(string start, string zoneText, TimeZoneInfo userZone)
    {
        if (!DateTime.TryParseExact(
                start.Trim(),
                ["yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm"],
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var local))
        {
            return null;
        }

        local = DateTime.SpecifyKind(local, DateTimeKind.Unspecified);
        var text = zoneText.Trim();
        if (text.Length > 0
            && TimeSpan.TryParseExact(text.TrimStart('+', '-'), ["hh\\:mm", "hhmm", "hh"], CultureInfo.InvariantCulture, out var offset))
        {
            return new DateTimeOffset(local, text.StartsWith('-') ? -offset : offset);
        }

        var zone = FindZone(text) ?? userZone;
        return new DateTimeOffset(local, zone.GetUtcOffset(local));
    }

    private static TimeZoneInfo? FindZone(string? text)
    {
        var name = (text ?? string.Empty).Trim();
        if (name.Length == 0)
        {
            return null;
        }

        if (Abbreviations.TryGetValue(name, out var mapped))
        {
            name = mapped;
        }

        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(name);
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return null;
        }
    }

    private static (string Company, string JobTitle, string InterviewTitle, string Start, string TimeZone, int? DurationMinutes) Parse(string text)
    {
        var start = text.IndexOf('{');
        var end = text.LastIndexOf('}');
        if (start < 0 || end <= start)
        {
            return (string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, null);
        }

        try
        {
            using var document = JsonDocument.Parse(text[start..(end + 1)]);
            var root = document.RootElement;
            static string Read(JsonElement root, string name) =>
                root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                    ? value.GetString()?.Trim() ?? string.Empty
                    : string.Empty;
            int? minutes = root.TryGetProperty("durationMinutes", out var duration)
                && duration.ValueKind == JsonValueKind.Number
                && duration.TryGetInt32(out var value)
                && value > 0
                    ? value
                    : null;
            return (Read(root, "company"), Read(root, "jobTitle"), Read(root, "interviewTitle"), Read(root, "start"), Read(root, "timeZone"), minutes);
        }
        catch (JsonException)
        {
            return (string.Empty, string.Empty, string.Empty, string.Empty, string.Empty, null);
        }
    }
}
