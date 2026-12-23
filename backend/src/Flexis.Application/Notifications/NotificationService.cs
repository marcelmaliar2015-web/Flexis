using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Flexis.Application.Ai;
using Flexis.Application.Automation;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Application.JobApplication.Fetch;
using Flexis.Application.JobApplication.Jobright;
using Flexis.Application.MailCheck;
using Flexis.Domain.JobApplication;
using Flexis.Domain.Notifications;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.Notifications;

/// <summary>
/// The bell in the header. Works out, from the current state of every feature, what the user should know or do:
/// interview suggestions and outcomes, upcoming interviews, mail needing action, AI keys at or near their daily
/// limit, failed jobright / pipeline / resume runs, finished resume runs, disconnected integrations, Mail Check
/// errors and open Status unlocks. Read / dismissed state is kept per notification version (fingerprint).
/// </summary>
public sealed class NotificationService
{
    public static readonly IReadOnlyList<(string Id, string Label, string Description)> Categories =
    [
        ("interviews", "Interviews", "Interviews scheduled by mail, upcoming interviews, and past ones without an outcome"),
        ("mail", "Mail Check", "Mail that needs your action, and Mail Check problems"),
        ("ai", "AI usage", "API keys that reached or are close to their daily spend limit"),
        ("jobright", "Job fetch", "Expired jobright session and failed feed runs"),
        ("automation", "Automation", "Failed pipeline runs"),
        ("resume", "Resume generation", "Finished resume runs and failed resumes"),
        ("integrations", "Connections", "Google not set up, not connected, or rate limited"),
        ("sheets", "Profile sheets", "Status columns that are temporarily unlocked")
    ];

    private static readonly TimeSpan UpcomingWindow = TimeSpan.FromHours(24);
    private static readonly TimeSpan NeedActionReadTimeout = TimeSpan.FromSeconds(15);
    private static readonly TimeSpan RecentRunWindow = TimeSpan.FromHours(24);
    private const decimal NearLimitShare = 0.8m;

    private readonly IUserNotificationRepository _states;
    private readonly IJobInterviewRepository _interviews;
    private readonly IMailCheckSettingsRepository _mailSettings;
    private readonly IMailConnectionRepository _mailConnections;
    private readonly MailCheckService _mailCheck;
    private readonly AiApiKeyService _aiKeys;
    private readonly JobrightAccountService _jobright;
    private readonly JobFetchService _fetch;
    private readonly PipelineAutomationService _automation;
    private readonly JobResumeRunRegistry _resumeRuns;
    private readonly GoogleConnectionService _google;
    private readonly ProfileStatusUnlockService _unlocks;
    private readonly ILogger<NotificationService> _logger;

    public NotificationService(
        IUserNotificationRepository states,
        IJobInterviewRepository interviews,
        IMailCheckSettingsRepository mailSettings,
        IMailConnectionRepository mailConnections,
        MailCheckService mailCheck,
        AiApiKeyService aiKeys,
        JobrightAccountService jobright,
        JobFetchService fetch,
        PipelineAutomationService automation,
        JobResumeRunRegistry resumeRuns,
        GoogleConnectionService google,
        ProfileStatusUnlockService unlocks,
        ILogger<NotificationService> logger)
    {
        _states = states;
        _interviews = interviews;
        _mailSettings = mailSettings;
        _mailConnections = mailConnections;
        _mailCheck = mailCheck;
        _aiKeys = aiKeys;
        _jobright = jobright;
        _fetch = fetch;
        _automation = automation;
        _resumeRuns = resumeRuns;
        _google = google;
        _unlocks = unlocks;
        _logger = logger;
    }

    private sealed record Draft(
        string Key,
        string Fingerprint,
        string Category,
        string Severity,
        string Title,
        string Detail,
        DateTimeOffset At,
        string Link,
        string Action);

    /// <summary>
    /// The bell for one person in their active group (ADR 061): notifications come from the group's data, read and
    /// dismiss state and muting are the person's own. Categories in areas the person cannot see are left out.
    /// </summary>
    public async Task<NotificationBoardDto> GetAsync(NotificationScope scope, CancellationToken cancellationToken)
    {
        var userId = scope.UserId;
        var groupId = scope.GroupId;
        var now = DateTimeOffset.UtcNow;
        var drafts = new List<Draft>();
        var unavailable = new List<string>();

        async Task Collect(string category, Func<Task> collect)
        {
            try
            {
                await collect();
            }
            catch (Exception exception) when (exception is not OperationCanceledException)
            {
                // One broken source must not take the bell down; say which one is missing instead.
                _logger.LogWarning(exception, "Notifications: {Category} could not be checked user={UserId}", category, userId);
                unavailable.Add(Categories.First(item => item.Id == category).Label);
            }
        }

        async Task CollectVisible(string category, Func<Task> collect)
        {
            if (scope.IsVisible(category))
            {
                await Collect(category, collect);
            }
        }

        await CollectVisible("interviews", () => InterviewsAsync(groupId, now, drafts, cancellationToken));
        await CollectVisible("mail", () => MailAsync(groupId, now, drafts, cancellationToken));
        await CollectVisible("ai", () => AiAsync(groupId, drafts, cancellationToken));
        await CollectVisible("jobright", () => JobrightAsync(groupId, drafts, cancellationToken));
        await CollectVisible("automation", () => AutomationAsync(groupId, drafts, cancellationToken));
        await CollectVisible("resume", () => { ResumeRuns(groupId, now, drafts); return Task.CompletedTask; });
        await CollectVisible("integrations", () => IntegrationsAsync(groupId, now, drafts, cancellationToken));
        await CollectVisible("sheets", () => UnlocksAsync(groupId, now, drafts, cancellationToken));

        var preferences = await _states.GetPreferencesAsync(userId, cancellationToken);
        var muted = preferences?.Muted() ?? new HashSet<string>();
        var states = (await _states.ListStatesAsync(userId, cancellationToken)).ToDictionary(item => item.Key, StringComparer.Ordinal);
        var items = new List<NotificationDto>();
        foreach (var draft in drafts)
        {
            if (muted.Contains(draft.Category) && draft.Severity != "critical")
            {
                continue;
            }

            var read = false;
            if (states.TryGetValue(draft.Key, out var state) && state.Fingerprint == draft.Fingerprint)
            {
                if (state.DismissedAt is not null)
                {
                    continue;
                }

                read = state.ReadAt is not null;
            }

            items.Add(new NotificationDto(
                draft.Key,
                draft.Fingerprint,
                draft.Category,
                draft.Severity,
                draft.Title,
                draft.Detail,
                draft.At,
                draft.Link,
                draft.Action,
                read));
        }

        // Records of notifications that are gone stay a week (so a flapping one doesn't pop up again), then go.
        // Only with a full picture: a user with several groups or hidden areas would otherwise lose the others' state.
        if (scope.PruneStates)
        {
            await _states.PruneAsync(userId, drafts.Select(item => item.Key).ToArray(), now.AddDays(-7), cancellationToken);
        }

        var ordered = items
            .OrderBy(item => item.Read)
            .ThenBy(item => SeverityRank(item.Severity))
            .ThenByDescending(item => item.At)
            .ToList();
        return new NotificationBoardDto(
            ordered,
            ordered.Count(item => !item.Read),
            Categories
                .Where(item => scope.IsVisible(item.Id))
                .Select(item => new NotificationCategoryDto(item.Id, item.Label, item.Description, muted.Contains(item.Id)))
                .ToList(),
            unavailable,
            now);
    }

    public async Task MarkReadAsync(NotificationScope scope, NotificationMarkRequest request, CancellationToken cancellationToken)
    {
        await ApplyAsync(scope, request, (state, now) => state.MarkRead(now), cancellationToken);
    }

    public async Task DismissAsync(NotificationScope scope, NotificationMarkRequest request, CancellationToken cancellationToken)
    {
        await ApplyAsync(scope, request, (state, now) => state.Dismiss(now), cancellationToken);
    }

    public async Task<NotificationBoardDto> SetPreferencesAsync(
        NotificationScope scope,
        NotificationPreferencesRequest request,
        CancellationToken cancellationToken)
    {
        var userId = scope.UserId;
        var now = DateTimeOffset.UtcNow;
        var known = Categories.Select(item => item.Id).ToHashSet(StringComparer.Ordinal);
        var preferences = await _states.GetPreferencesAsync(userId, cancellationToken);
        if (preferences is null)
        {
            preferences = UserNotificationPreferences.Create(userId, now);
            await _states.AddPreferencesAsync(preferences, cancellationToken);
        }

        preferences.SetMuted((request.Muted ?? []).Where(known.Contains), now);
        await _states.SaveChangesAsync(cancellationToken);
        return await GetAsync(scope, cancellationToken);
    }

    private async Task ApplyAsync(
        NotificationScope scope,
        NotificationMarkRequest request,
        Action<UserNotificationState, DateTimeOffset> apply,
        CancellationToken cancellationToken)
    {
        var userId = scope.UserId;
        var now = DateTimeOffset.UtcNow;
        var targets = request.Items
            ?? (await GetAsync(scope, cancellationToken)).Items.Select(item => new NotificationRef(item.Key, item.Fingerprint)).ToList();
        var states = (await _states.ListStatesAsync(userId, cancellationToken)).ToDictionary(item => item.Key, StringComparer.Ordinal);
        foreach (var target in targets.Where(item => !string.IsNullOrWhiteSpace(item.Key)).DistinctBy(item => item.Key))
        {
            if (!states.TryGetValue(target.Key, out var state))
            {
                state = UserNotificationState.Create(userId, target.Key, target.Fingerprint ?? string.Empty, now);
                await _states.AddStateAsync(state, cancellationToken);
                states[target.Key] = state;
            }
            else
            {
                state.Track(target.Fingerprint ?? string.Empty, now);
            }

            apply(state, now);
        }

        await _states.SaveChangesAsync(cancellationToken);
    }

    private async Task InterviewsAsync(Guid userId, DateTimeOffset now, List<Draft> drafts, CancellationToken cancellationToken)
    {
        const string link = "/job-application?tab=interviews";
        foreach (var suggestion in (await _interviews.ListSuggestionsAsync(userId, cancellationToken))
            .Where(item => item.State == JobInterviewSuggestionState.Pending))
        {
            var what = suggestion.Company.Length > 0 ? suggestion.Company : suggestion.Subject;
            var details = new[] { suggestion.Position, suggestion.Title }.Where(item => item.Length > 0).ToList();
            drafts.Add(new Draft(
                $"interview-suggestion:{suggestion.Id}",
                "1",
                "interviews",
                "warning",
                $"Interview scheduled by mail: {what}",
                details.Count > 0
                    ? $"{string.Join(" · ", details)}. Add it to Interviews so it is tracked and counted once finished."
                    : "Add it to Interviews so it is tracked and counted once finished.",
                suggestion.ReceivedAt ?? suggestion.CreatedAt,
                link,
                "Review"));
        }

        foreach (var interview in await _interviews.ListAsync(userId, cancellationToken))
        {
            var name = interview.Title.Length > 0 ? $"{interview.CompanyName} — {interview.Title}" : interview.CompanyName;
            if (interview.NeedsOutcome(now))
            {
                drafts.Add(new Draft(
                    $"interview-outcome:{interview.Id}",
                    Stamp(interview.ScheduledAt),
                    "interviews",
                    "warning",
                    $"Did your interview happen? {name}",
                    "Its time has passed and it is still Not started. Mark it Finished (counted on Financial) or Cancelled.",
                    interview.ScheduledAt!.Value.AddMinutes(interview.DurationMinutes),
                    link,
                    "Set outcome"));
            }
            else if (interview.Status == JobInterviewStatus.NotStarted
                && interview.ScheduledAt is { } at
                && at > now
                && at - now <= UpcomingWindow)
            {
                drafts.Add(new Draft(
                    $"interview-upcoming:{interview.Id}",
                    Stamp(at),
                    "interviews",
                    "info",
                    $"Upcoming interview: {name}",
                    interview.Position.Length > 0 ? interview.Position : "Starts within 24 hours.",
                    at,
                    link,
                    "Open"));
            }
        }
    }

    private async Task MailAsync(Guid userId, DateTimeOffset now, List<Draft> drafts, CancellationToken cancellationToken)
    {
        var settings = await _mailSettings.GetByUserIdAsync(userId, cancellationToken);
        var mailboxes = await _mailConnections.ListByUserIdAsync(userId, cancellationToken);
        if (mailboxes.Count == 0)
        {
            return;
        }

        if (settings?.ApiKeyId is null)
        {
            drafts.Add(new Draft(
                "mail-no-key",
                "1",
                "mail",
                "critical",
                "Mail Check has no AI key",
                "New mail is not being labelled. Assign an API key to Mail Check on Settings → API keys.",
                now,
                "/settings?tab=api-keys",
                "Assign key"));
        }
        else if (!string.IsNullOrWhiteSpace(settings.LastError))
        {
            drafts.Add(new Draft(
                "mail-error",
                Hash(settings.LastError),
                "mail",
                "warning",
                "Mail Check reported a problem",
                settings.LastError,
                settings.LastRunAt ?? now,
                "/mail-check",
                "Open Mail Check"));
        }

        if (settings is null)
        {
            return;
        }

        // Mirror the Need action tab (live mailbox view): handled mail (relabelled, deleted) drops out, and the
        // notification goes away when the tab is empty. The list is cached briefly so polling stays cheap.
        var items = MailNeedActionSnapshot.Get(userId, now);
        if (items is null)
        {
            using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
            timeout.CancelAfter(NeedActionReadTimeout);
            try
            {
                items = (await _mailCheck.GetNeedActionInboxAsync(userId, timeout.Token)).Items;
            }
            catch (OperationCanceledException) when (!cancellationToken.IsCancellationRequested)
            {
                throw new TimeoutException("Reading Need action mail took too long.");
            }
        }

        if (items.Count > 0)
        {
            var names = items
                .GroupBy(item => item.Label)
                .OrderByDescending(group => group.Count())
                .Select(group => $"{group.Count()} {group.Key}");
            var newest = items[0];
            drafts.Add(new Draft(
                "mail-need-action",
                Hash(newest.MailboxId.ToString("N") + ":" + newest.Id),
                "mail",
                "warning",
                $"{items.Count} mail{(items.Count == 1 ? "" : "s")} on Need action",
                $"{string.Join(", ", names)}. Relabel or delete what you have handled and it leaves this list.",
                ParseDate(newest.Date) ?? now,
                "/mail-check?tab=need-action",
                "Open Need action"));
        }
    }

    private static DateTimeOffset? ParseDate(string value) =>
        DateTimeOffset.TryParse(value, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.AssumeUniversal, out var parsed)
            ? parsed
            : null;

    private async Task AiAsync(Guid userId, List<Draft> drafts, CancellationToken cancellationToken)
    {
        foreach (var key in await _aiKeys.ListAsync(userId, cancellationToken))
        {
            if (!key.DailyLimitEnabled || key.DailyLimitUsd <= 0)
            {
                continue;
            }

            var day = DayStamp(key.TimeZone);
            var spent = key.SpentTodayUsd.ToString("0.00", CultureInfo.InvariantCulture);
            var limit = key.DailyLimitUsd.ToString("0.00", CultureInfo.InvariantCulture);
            if (key.LimitReached)
            {
                drafts.Add(new Draft(
                    $"ai-limit:{key.Id}",
                    $"{day}:reached",
                    "ai",
                    "critical",
                    $"Daily AI limit reached: {key.Name}",
                    $"${spent} of ${limit} spent today. Flexis stops using this key until midnight ({key.TimeZone}): "
                        + $"{(key.UsedBy.Count > 0 ? string.Join(", ", key.UsedBy) : "nothing")} is paused. Raise or turn off the limit to continue now.",
                    DateTimeOffset.UtcNow,
                    "/settings?tab=api-keys",
                    "Change limit"));
            }
            else if (key.SpentTodayUsd >= key.DailyLimitUsd * NearLimitShare)
            {
                var share = (int)Math.Floor(key.SpentTodayUsd / key.DailyLimitUsd * 100);
                drafts.Add(new Draft(
                    $"ai-limit:{key.Id}",
                    $"{day}:near",
                    "ai",
                    "warning",
                    $"AI key at {share}% of its daily limit: {key.Name}",
                    $"${spent} of ${limit} spent today. At the limit, Flexis pauses this key until midnight.",
                    DateTimeOffset.UtcNow,
                    "/usage?tab=keys",
                    "View usage"));
            }
        }
    }

    private async Task JobrightAsync(Guid userId, List<Draft> drafts, CancellationToken cancellationToken)
    {
        const string link = "/automation?tab=sources";
        var account = await _jobright.GetAsync(userId, cancellationToken);
        var feeds = await _fetch.ListFeedsAsync(userId, cancellationToken);
        var usesJobright = feeds.Any(feed => feed.Engines.Any(engine => engine.Enabled && engine.Engine == FetchEngines.Jobright));
        if (usesJobright && account.HasSession && string.Equals(account.SessionState, "expired", StringComparison.OrdinalIgnoreCase))
        {
            drafts.Add(new Draft(
                "jobright-session",
                Stamp(account.SessionCheckedAt),
                "jobright",
                "critical",
                "jobright session expired",
                "The jobright engine stops until you paste a fresh session on Automation → Sources → Engines.",
                account.SessionCheckedAt ?? DateTimeOffset.UtcNow,
                link,
                "Fix session"));
        }

        foreach (var feed in feeds)
        {
            if (feed.LastRun is { } run
                && feed.Running is null
                && (run.Status == "failed" || run.Status == "partial"))
            {
                drafts.Add(new Draft(
                    $"jobright-run:{feed.Id:N}",
                    Stamp(run.At),
                    "jobright",
                    run.Status == "failed" ? "warning" : "info",
                    run.Status == "failed" ? $"{feed.Name}: fetch failed" : $"{feed.Name}: some engines stopped early",
                    run.Message,
                    run.At,
                    link,
                    "View feeds"));
            }
        }
    }

    private async Task AutomationAsync(Guid userId, List<Draft> drafts, CancellationToken cancellationToken)
    {
        var board = await _automation.GetAsync(userId, cancellationToken);
        if (board.Running is null && board.LastRun is { } run && run.Outcome == "failed")
        {
            drafts.Add(new Draft(
                "automation-run",
                run.Id.ToString("N"),
                "automation",
                "warning",
                "Pipeline run failed",
                run.Message.Length > 0 ? run.Message : "Open Automation to see which pipeline failed.",
                run.FinishedAt ?? run.QueuedAt,
                "/automation",
                "View run"));
        }
    }

    private void ResumeRuns(Guid userId, DateTimeOffset now, List<Draft> drafts)
    {
        foreach (var run in _resumeRuns.ListForUser(userId).Select(item => item.ToDto()))
        {
            if (run.State is "running" or "queued" || run.FinishedAt is not { } finished || now - finished > RecentRunWindow)
            {
                continue;
            }

            var failed = run.Failed;
            drafts.Add(new Draft(
                $"resume-run:{run.RunId}",
                $"{run.Succeeded}:{failed}",
                "resume",
                failed > 0 ? "warning" : "success",
                failed > 0
                    ? $"Resume run for {run.ProfileTitle}: {failed} failed"
                    : $"Resumes ready for {run.ProfileTitle}",
                failed > 0
                    ? $"{run.Succeeded} of {run.Total} created, {failed} failed. Retry them from Resume generation."
                    : $"{run.Succeeded} resume{(run.Succeeded == 1 ? "" : "s")} created and linked in Download.",
                finished,
                "/job-application?tab=resume",
                failed > 0 ? "Retry" : "Open"));
        }
    }

    private async Task IntegrationsAsync(Guid userId, DateTimeOffset now, List<Draft> drafts, CancellationToken cancellationToken)
    {
        var google = await _google.GetStatusAsync(userId, cancellationToken);
        if (!google.Configured)
        {
            drafts.Add(new Draft(
                "google-client",
                "1",
                "integrations",
                "critical",
                "Google is not set up",
                "Save the Google Cloud client on Settings before connecting.",
                now,
                "/settings",
                "Open Settings"));
        }
        else if (!google.Connected)
        {
            drafts.Add(new Draft(
                "google",
                "1",
                "integrations",
                "critical",
                "Google is not connected",
                "Profile sheets, Drive, search and Financial stay empty until you connect Google.",
                now,
                "/job-application",
                "Connect"));
        }
        else
        {
            foreach (var client in google.FallbackClients.Where(item => item.RateLimitedUntil is { } until && until > now))
            {
                drafts.Add(new Draft(
                    $"google-limit:{client.ClientCredentialId}",
                    Stamp(client.RateLimitedUntil),
                    "integrations",
                    "info",
                    $"Google is rate limiting {client.Label}",
                    "Flexis uses another linked client meanwhile, or waits until the limit ends.",
                    now,
                    "/settings",
                    "Open Settings"));
            }
        }
    }

    private async Task UnlocksAsync(Guid userId, DateTimeOffset now, List<Draft> drafts, CancellationToken cancellationToken)
    {
        foreach (var unlock in (await _unlocks.ListAsync(userId, cancellationToken)).Items.Where(item => item.ExpiresAt > now))
        {
            drafts.Add(new Draft(
                $"status-unlock:{unlock.Id}",
                Stamp(unlock.ExpiresAt),
                "sheets",
                "info",
                $"Status is unlocked on {unlock.ProfileTitle}",
                $"{unlock.RowsLabel}. Invited editors can change Status until it locks again.",
                unlock.CreatedAt,
                "/job-application?tab=profiles",
                "Manage"));
        }
    }

    private static int SeverityRank(string severity) => severity switch
    {
        "critical" => 0,
        "warning" => 1,
        "success" => 2,
        _ => 3
    };

    private static string Stamp(DateTimeOffset? value) =>
        value?.ToUnixTimeSeconds().ToString(CultureInfo.InvariantCulture) ?? "0";

    private static string DayStamp(string timeZone)
    {
        TimeZoneInfo zone;
        try
        {
            zone = TimeZoneInfo.FindSystemTimeZoneById(timeZone);
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            zone = TimeZoneInfo.Utc;
        }

        return TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private static string Hash(string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(value)))[..16];
}

/// <summary>Whose bell, for which group, and which categories they may see (ADR 061).</summary>
public sealed record NotificationScope(Guid UserId, Guid GroupId, IReadOnlySet<string> HiddenCategories, bool PruneStates)
{
    public bool IsVisible(string category) => !HiddenCategories.Contains(category);
}
