using Flexis.Application.Common;
using Flexis.Application.MailCheck;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Job Application → Interviews: interviews per application with a status (not started, finished, cancelled),
/// suggestions from "scheduled" mails, and reminders to settle interviews whose time has passed. Financial counts
/// only finished interviews (see <see cref="FinishedByProfileAsync"/>).
/// </summary>
public sealed class JobInterviewService
{
    private const int CandidatesPerSuggestion = 5;
    private const int SearchLimit = 25;

    private readonly IJobInterviewRepository _interviews;
    private readonly IJobCatalogRepository _catalog;
    private readonly JobListingProjectionService _projections;
    private readonly JobListingIdentityService _identities;
    private readonly IMailCheckProcessedMessageRepository _mails;

    public JobInterviewService(
        IJobInterviewRepository interviews,
        IJobCatalogRepository catalog,
        JobListingProjectionService projections,
        JobListingIdentityService identities,
        IMailCheckProcessedMessageRepository mails)
    {
        _mails = mails;
        _interviews = interviews;
        _catalog = catalog;
        _projections = projections;
        _identities = identities;
    }

    public static string StatusText(JobInterviewStatus status) => status switch
    {
        JobInterviewStatus.Finished => "finished",
        JobInterviewStatus.NotBilled => "not-billed",
        JobInterviewStatus.Cancelled => "cancelled",
        _ => "not-started"
    };

    public static JobInterviewStatus ParseStatus(string? text) => (text ?? string.Empty).Trim().ToLowerInvariant() switch
    {
        "not-started" or "notstarted" or "not started" or "" => JobInterviewStatus.NotStarted,
        "finished" => JobInterviewStatus.Finished,
        "not-billed" or "notbilled" or "not billed" or "unbilled" => JobInterviewStatus.NotBilled,
        "cancelled" or "canceled" => JobInterviewStatus.Cancelled,
        _ => throw new ValidationFailedException("Interview status must be not started, finished, finished (not billed) or cancelled.")
    };

    /// <summary>Finished interviews per profile, for Financial: (profile, listing key) → count, plus the time each
    /// was held (scheduled time, else when it was marked finished).</summary>
    public async Task<IReadOnlyList<(Guid ProfileId, string ListingKey, DateTimeOffset HeldAt)>> FinishedByProfileAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        return (await _interviews.ListAsync(userId, cancellationToken))
            .Where(item => item.Status == JobInterviewStatus.Finished)
            .Select(item => (item.ProfileId, item.ListingKey, item.ScheduledAt ?? item.StatusChangedAt ?? item.UpdatedAt))
            .ToList();
    }

    public async Task<InterviewBoardDto> GetBoardAsync(Guid userId, CancellationToken cancellationToken)
    {
        await DedupAsync(userId, cancellationToken);
        var now = DateTimeOffset.UtcNow;
        var profiles = await ProfilesAsync(userId, cancellationToken);
        var rows = await RowsAsync(userId, profiles, cancellationToken);
        var rowsByKey = rows
            .GroupBy(row => (row.ProfileId, row.ListingKey))
            .ToDictionary(group => group.Key, group => group.OrderBy(row => row.Tab.Length).First());
        var identities = (await _identities.EnsureAsync(userId, cancellationToken))
            .ToDictionary(item => (item.ProfileId, item.ListingKey));

        var rejectionMails = (await _mails.ListByLabelsAsync(userId, JobApplicationTrackerService.RejectionLabels, cancellationToken))
            .OrderByDescending(item => item.ReceivedAt ?? item.ProcessedAt)
            .ToList();
        var interviews = (await _interviews.ListAsync(userId, cancellationToken))
            .OrderBy(item => item.ScheduledAt is null ? 1 : 0)
            .ThenByDescending(item => item.ScheduledAt)
            .ThenByDescending(item => item.CreatedAt)
            .Select(item =>
            {
                var linked = item.ListingKey.Length > 0 && rowsByKey.ContainsKey((item.ProfileId, item.ListingKey));
                var rejection = RejectionFor(item, rejectionMails);
                identities.TryGetValue((item.ProfileId, item.ListingKey), out var identity);
                return new InterviewDto(
                    item.Id,
                    item.ProfileId,
                    profiles.GetValueOrDefault(item.ProfileId)?.Title ?? "Deleted profile",
                    item.ListingKey,
                    item.ListingKey.Length > 0 ? identity?.Code ?? string.Empty : string.Empty,
                    item.CompanyName,
                    item.Position,
                    item.Link,
                    item.ListingKey.Length > 0 ? identity?.ResumeUrl ?? string.Empty : string.Empty,
                    linked,
                    item.Title,
                    item.ScheduledAt,
                    item.DurationMinutes,
                    StatusText(item.Status),
                    item.StatusChangedAt,
                    item.NeedsOutcome(now),
                    item.Notes,
                    item.Source,
                    item.MailConnectionId,
                    item.MessageId,
                    item.CreatedAt,
                    false,
                    rejection,
                    rejection is not null
                        && item.Status == JobInterviewStatus.NotStarted
                        && !string.Equals(item.RejectionKeptMessageId, rejection.MessageId, StringComparison.Ordinal));
            })
            .ToList();

        var stored = await _interviews.ListAsync(userId, cancellationToken);
        var allSuggestions = await _interviews.ListSuggestionsAsync(userId, cancellationToken);
        var suggestions = allSuggestions
            .Where(item => item.State == JobInterviewSuggestionState.Pending)
            .OrderByDescending(item => item.ReceivedAt)
            .Select(item => new InterviewSuggestionDto(
                item.Id,
                item.MailConnectionId,
                item.MessageId,
                item.Subject,
                item.FromAddress,
                item.ReceivedAt,
                item.Read,
                item.Company,
                item.Position,
                item.Title,
                item.ScheduledAt,
                item.DurationMinutes,
                Candidates(rows, item.Company, item.Position, item.FromAddress),
                RescheduleTarget(stored, item, now)?.Id))
            .ToList();

        var counts = new InterviewCountsDto(
            interviews.Count(item => item.Status == "not-started"),
            interviews.Count(item => item.Status == "finished"),
            interviews.Count(item => item.Status == "cancelled"),
            interviews.Count(item => item.NeedsOutcome),
            suggestions.Count,
            interviews.Count(item => item.RejectionNeedsAttention),
            interviews.Count(item => item.Status == "not-billed"));
        return new InterviewBoardDto(
            profiles.Values.OrderBy(item => item.Title, StringComparer.OrdinalIgnoreCase).ToList(),
            interviews,
            suggestions,
            counts,
            MailLinks(stored, allSuggestions));
    }

    /// <summary>One entry per mail that scheduled an interview: the interview made from it wins, then the
    /// suggestion's state.</summary>
    internal static IReadOnlyList<InterviewMailLinkDto> MailLinks(
        IEnumerable<JobInterview> interviews,
        IEnumerable<JobInterviewSuggestion> suggestions)
    {
        var links = new Dictionary<(Guid, string), InterviewMailLinkDto>();
        var live = interviews.ToDictionary(item => item.Id);
        foreach (var suggestion in suggestions)
        {
            var interview = suggestion.InterviewId is { } id ? live.GetValueOrDefault(id) : null;
            var state = suggestion.State switch
            {
                JobInterviewSuggestionState.Accepted when interview is not null => "added",
                JobInterviewSuggestionState.Pending => "pending",
                _ => "dismissed",
            };
            links[(suggestion.MailConnectionId, suggestion.MessageId)] = new InterviewMailLinkDto(
                suggestion.MailConnectionId,
                suggestion.MessageId,
                state,
                interview?.Id,
                state == "pending" ? suggestion.Id : null,
                interview?.ScheduledAt ?? suggestion.ScheduledAt);
        }

        foreach (var interview in live.Values)
        {
            if (interview.MailConnectionId is { } connection && interview.MessageId.Length > 0)
            {
                links[(connection, interview.MessageId)] = new InterviewMailLinkDto(
                    connection, interview.MessageId, "added", interview.Id, null, interview.ScheduledAt);
            }
        }

        return links.Values.ToList();
    }

    /// <summary>Rows to pick from: by job ID (FX-00123 / 123), else every word in company or position.</summary>
    public async Task<IReadOnlyList<InterviewRowOptionDto>> SearchRowsAsync(
        Guid userId,
        string? query,
        Guid? profileId,
        CancellationToken cancellationToken)
    {
        var profiles = await ProfilesAsync(userId, cancellationToken);
        var rows = (await RowsAsync(userId, profiles, cancellationToken))
            .Where(row => profileId is null || row.ProfileId == profileId);
        var text = (query ?? string.Empty).Trim();
        if (text.Length == 0)
        {
            return rows.Where(row => row.Tab.Length == 0).Take(SearchLimit).ToList();
        }

        if (JobListingIdentity.ParseCode(text) is { } number && (text.StartsWith("fx", StringComparison.OrdinalIgnoreCase) || text.All(char.IsAsciiDigit)))
        {
            var code = JobListingIdentity.FormatCode(number);
            var byId = rows.Where(row => string.Equals(row.ListingId, code, StringComparison.OrdinalIgnoreCase)).ToList();
            if (byId.Count > 0 || text.StartsWith("fx", StringComparison.OrdinalIgnoreCase))
            {
                return byId;
            }
        }

        var words = text.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return rows
            .Where(row => words.All(word =>
                row.Company.Contains(word, StringComparison.OrdinalIgnoreCase)
                || row.Position.Contains(word, StringComparison.OrdinalIgnoreCase)))
            .OrderBy(row => row.Tab.Length == 0 ? 0 : 1)
            .ThenBy(row => row.Company.StartsWith(words[0], StringComparison.OrdinalIgnoreCase) ? 0 : 1)
            .Take(SearchLimit)
            .ToList();
    }

    public async Task<InterviewDto> CreateAsync(Guid userId, InterviewSaveRequest request, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        JobInterviewSuggestion? suggestion = null;
        if (request.SuggestionId is { } suggestionId)
        {
            suggestion = await _interviews.GetSuggestionAsync(userId, suggestionId, cancellationToken)
                ?? throw new NotFoundException("That mail suggestion was not found.");
            if (suggestion.State != JobInterviewSuggestionState.Pending)
            {
                throw new ValidationFailedException("That mail suggestion was already handled.");
            }
        }

        var duplicate = await FindDuplicateAsync(userId, request, cancellationToken);
        if (duplicate is not null)
        {
            // Same application at the same time: fill in what the existing interview is missing instead of adding
            // a second one.
            var merged = request with
            {
                ListingKey = duplicate.ListingKey.Length > 0 ? duplicate.ListingKey : request.ListingKey,
                Company = InterviewDuplicates.Pick(duplicate.CompanyName, request.Company ?? string.Empty),
                Position = InterviewDuplicates.Pick(duplicate.Position, request.Position ?? string.Empty),
                Link = InterviewDuplicates.Pick(duplicate.Link, request.Link ?? string.Empty),
                Title = InterviewDuplicates.Pick(duplicate.Title, request.Title ?? string.Empty),
                ScheduledAt = duplicate.ScheduledAt ?? request.ScheduledAt,
                DurationMinutes = duplicate.ScheduledAt is not null ? duplicate.DurationMinutes : request.DurationMinutes ?? duplicate.DurationMinutes,
                Notes = MergeNotes(duplicate.Notes, request.Notes),
                Status = duplicate.Status == JobInterviewStatus.NotStarted ? request.Status : null,
                ProfileId = duplicate.ListingKey.Length > 0 ? duplicate.ProfileId : request.ProfileId
            };
            await ApplyAsync(userId, duplicate, merged, now, cancellationToken);
            suggestion?.Accept(duplicate.Id, now);
            await _interviews.SaveChangesAsync(cancellationToken);
            JobFinancialService.InvalidateBoardCache(userId);
            return (await FindAsync(userId, duplicate.Id, cancellationToken)) with { Merged = true };
        }

        var interview = JobInterview.Create(
            userId,
            request.ProfileId,
            suggestion is null ? "manual" : "mail",
            suggestion?.MailConnectionId,
            suggestion?.MessageId ?? string.Empty,
            now);
        await ApplyAsync(userId, interview, request, now, cancellationToken);
        await _interviews.AddAsync(interview, cancellationToken);
        suggestion?.Accept(interview.Id, now);
        await _interviews.SaveChangesAsync(cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        return await FindAsync(userId, interview.Id, cancellationToken);
    }

    public async Task<InterviewDto> UpdateAsync(Guid userId, Guid id, InterviewSaveRequest request, CancellationToken cancellationToken)
    {
        var interview = await _interviews.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Interview not found.");
        await ApplyAsync(userId, interview, request, DateTimeOffset.UtcNow, cancellationToken);
        await _interviews.SaveChangesAsync(cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        return await FindAsync(userId, id, cancellationToken);
    }

    public async Task<InterviewDto> SetStatusAsync(Guid userId, Guid id, string status, CancellationToken cancellationToken)
    {
        var interview = await _interviews.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Interview not found.");
        interview.SetStatus(ParseStatus(status), DateTimeOffset.UtcNow);
        await _interviews.SaveChangesAsync(cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        return await FindAsync(userId, id, cancellationToken);
    }

    public async Task DeleteAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var interview = await _interviews.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Interview not found.");
        _interviews.Remove(interview);
        await _interviews.SaveChangesAsync(cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
    }

    /// <summary>A newer mail for an interview already on the list (usually a reschedule): copy its time, name and
    /// length to that interview and mark the mail handled.</summary>
    public async Task<InterviewDto> MergeSuggestionAsync(
        Guid userId,
        Guid suggestionId,
        InterviewMergeRequest request,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var suggestion = await _interviews.GetSuggestionAsync(userId, suggestionId, cancellationToken)
            ?? throw new NotFoundException("That mail suggestion was not found.");
        var interview = await _interviews.GetAsync(userId, request.InterviewId, cancellationToken)
            ?? throw new NotFoundException("Interview not found.");
        interview.Update(
            interview.ProfileId,
            interview.ListingKey,
            InterviewDuplicates.Pick(interview.CompanyName, suggestion.Company),
            InterviewDuplicates.Pick(interview.Position, suggestion.Position),
            interview.Link,
            InterviewDuplicates.Pick(suggestion.Title, interview.Title),
            suggestion.ScheduledAt ?? interview.ScheduledAt,
            suggestion.DurationMinutes ?? interview.DurationMinutes,
            interview.Notes,
            now);
        if (interview.Status == JobInterviewStatus.Cancelled && suggestion.ScheduledAt > now)
        {
            interview.SetStatus(JobInterviewStatus.NotStarted, now);
        }

        suggestion.Accept(interview.Id, now);
        await _interviews.SaveChangesAsync(cancellationToken);
        JobFinancialService.InvalidateBoardCache(userId);
        return await FindAsync(userId, interview.Id, cancellationToken);
    }

    /// <summary>
    /// Removes duplicates: interviews for the same application at the same time are merged into one (Finished
    /// beats Not started beats Cancelled, then the one tied to a sheet row); a mail suggestion for an interview
    /// already on the list at that time is marked handled; mail suggestions for the same application are reduced to
    /// the newest one (a later mail usually confirms or reschedules the earlier one). Returns how many were removed.
    /// </summary>
    public async Task<int> DedupAsync(Guid userId, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var removed = 0;
        var interviews = (await _interviews.ListAsync(userId, cancellationToken))
            .OrderBy(item => item.Status switch
            {
                JobInterviewStatus.Finished or JobInterviewStatus.NotBilled => 0,
                JobInterviewStatus.NotStarted => 1,
                _ => 2
            })
            .ThenBy(item => item.ListingKey.Length > 0 ? 0 : 1)
            .ThenBy(item => item.ScheduledAt is null ? 1 : 0)
            .ThenBy(item => item.CreatedAt)
            .ToList();
        var kept = new List<JobInterview>();
        foreach (var interview in interviews)
        {
            var keeper = kept.FirstOrDefault(item => SameInterview(item, interview));
            if (keeper is null)
            {
                kept.Add(interview);
                continue;
            }

            keeper.Update(
                keeper.ProfileId,
                keeper.ListingKey.Length > 0 ? keeper.ListingKey : interview.ListingKey,
                InterviewDuplicates.Pick(keeper.CompanyName, interview.CompanyName),
                InterviewDuplicates.Pick(keeper.Position, interview.Position),
                InterviewDuplicates.Pick(keeper.Link, interview.Link),
                InterviewDuplicates.Pick(keeper.Title, interview.Title),
                keeper.ScheduledAt ?? interview.ScheduledAt,
                keeper.ScheduledAt is not null ? keeper.DurationMinutes : interview.DurationMinutes,
                MergeNotes(keeper.Notes, interview.Notes),
                now);
            _interviews.Remove(interview);
            removed++;
        }

        var suggestions = (await _interviews.ListSuggestionsAsync(userId, cancellationToken))
            .Where(item => item.State == JobInterviewSuggestionState.Pending && item.Read)
            .OrderByDescending(item => item.ScheduledAt is not null ? 1 : 0)
            .ThenByDescending(item => item.ReceivedAt ?? item.CreatedAt)
            .ToList();
        var keptSuggestions = new List<JobInterviewSuggestion>();
        foreach (var suggestion in suggestions)
        {
            var existing = kept.FirstOrDefault(item =>
                item.Status != JobInterviewStatus.Cancelled
                && SuggestionMatches(item, suggestion)
                && InterviewDuplicates.SameSlot(item.ScheduledAt, suggestion.ScheduledAt));
            if (existing is not null)
            {
                if (existing.ScheduledAt is null && suggestion.ScheduledAt is not null)
                {
                    existing.Update(
                        existing.ProfileId, existing.ListingKey, existing.CompanyName, existing.Position, existing.Link,
                        InterviewDuplicates.Pick(existing.Title, suggestion.Title), suggestion.ScheduledAt,
                        suggestion.DurationMinutes ?? existing.DurationMinutes, existing.Notes, now);
                }

                suggestion.Accept(existing.Id, now);
                removed++;
                continue;
            }

            // Newest mail with a time first, so the reschedule or confirmation is the one that stays.
            if (keptSuggestions.Any(item =>
                    item.Company.Trim().Length > 0
                    && InterviewDuplicates.SameRole(
                        Guid.Empty, string.Empty, item.Company, item.Position,
                        Guid.Empty, string.Empty, suggestion.Company, suggestion.Position)))
            {
                suggestion.Dismiss(now);
                removed++;
                continue;
            }

            keptSuggestions.Add(suggestion);
        }

        if (removed > 0)
        {
            await _interviews.SaveChangesAsync(cancellationToken);
            JobFinancialService.InvalidateBoardCache(userId);
        }

        return removed;
    }

    public async Task DismissSuggestionAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var suggestion = await _interviews.GetSuggestionAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("That mail suggestion was not found.");
        suggestion.Dismiss(DateTimeOffset.UtcNow);
        await _interviews.SaveChangesAsync(cancellationToken);
    }

    private async Task ApplyAsync(
        Guid userId,
        JobInterview interview,
        InterviewSaveRequest request,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var profiles = await ProfilesAsync(userId, cancellationToken);
        if (!profiles.ContainsKey(request.ProfileId))
        {
            throw new ValidationFailedException("Choose the profile this interview is for.");
        }

        var key = (request.ListingKey ?? string.Empty).Trim();
        string company, position, link;
        if (key.Length > 0)
        {
            var row = (await RowsAsync(userId, profiles, cancellationToken))
                .Where(item => item.ProfileId == request.ProfileId && item.ListingKey == key)
                .OrderBy(item => item.Tab.Length)
                .FirstOrDefault();
            if (row is null && !(interview.ProfileId == request.ProfileId && interview.ListingKey == key))
            {
                throw new ValidationFailedException("That application is no longer on the profile sheet. Pick it again.");
            }

            // A row that left the sheet keeps the details stored when the interview was linked.
            company = row?.Company ?? interview.CompanyName;
            position = row?.Position ?? interview.Position;
            link = row?.Link ?? interview.Link;
        }
        else
        {
            company = (request.Company ?? string.Empty).Trim();
            position = (request.Position ?? string.Empty).Trim();
            link = (request.Link ?? string.Empty).Trim();
            if (company.Length == 0)
            {
                throw new ValidationFailedException("Pick the application, or enter at least the company.");
            }
        }

        interview.Update(
            request.ProfileId,
            key,
            company,
            position,
            link,
            request.Title ?? string.Empty,
            request.ScheduledAt,
            request.DurationMinutes ?? interview.DurationMinutes,
            request.Notes ?? string.Empty,
            now);
        if (request.Status is not null)
        {
            interview.SetStatus(ParseStatus(request.Status), now);
        }
    }

    /// <summary>"Keep interview": this rejection mail is about something else (or the process goes on).</summary>
    public async Task<InterviewDto> KeepDespiteRejectionAsync(
        Guid userId,
        Guid id,
        InterviewKeepRequest request,
        CancellationToken cancellationToken)
    {
        var interview = await _interviews.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Interview not found.");
        interview.KeepDespiteRejection(request.MessageId ?? string.Empty, DateTimeOffset.UtcNow);
        await _interviews.SaveChangesAsync(cancellationToken);
        return await FindAsync(userId, id, cancellationToken);
    }

    /// <summary>The newest rejection mail for the interview's application: same company (named in the mail, else the
    /// sender's own domain) and a similar or unknown role, received no earlier than a few days before the interview
    /// was added — an older rejection is about an earlier application.</summary>
    private static InterviewRejectionDto? RejectionFor(
        JobInterview interview,
        IReadOnlyList<Flexis.Domain.MailCheck.MailCheckProcessedMessage> mails)
    {
        var since = (interview.ScheduledAt is { } at && at < interview.CreatedAt ? at : interview.CreatedAt).AddDays(-3);
        foreach (var mail in mails)
        {
            var received = mail.ReceivedAt ?? mail.ProcessedAt;
            if (received < since)
            {
                break;
            }

            var company = mail.JobCompany.Trim().Length > 0
                ? mail.JobCompany
                : JobApplicationTrackerService.SenderCompany(mail.FromAddress) ?? string.Empty;
            if (company.Length == 0)
            {
                continue;
            }

            if (InterviewDuplicates.SameRole(
                    interview.ProfileId, interview.ListingKey, interview.CompanyName, interview.Position,
                    null, string.Empty, company, mail.JobTitle))
            {
                return new InterviewRejectionDto(mail.MailConnectionId, mail.MessageId, received, mail.Subject, mail.FromAddress);
            }
        }

        return null;
    }

    private static bool SameInterview(JobInterview a, JobInterview b) =>
        InterviewDuplicates.SameRole(a.ProfileId, a.ListingKey, a.CompanyName, a.Position, b.ProfileId, b.ListingKey, b.CompanyName, b.Position)
        && InterviewDuplicates.SameSlot(a.ScheduledAt, b.ScheduledAt);

    private static bool SuggestionMatches(JobInterview interview, JobInterviewSuggestion suggestion) =>
        suggestion.Company.Trim().Length > 0
        && InterviewDuplicates.SameRole(
            interview.ProfileId, interview.ListingKey, interview.CompanyName, interview.Position,
            null, string.Empty, suggestion.Company, suggestion.Position);

    /// <summary>A pending interview for the same application at a different, still upcoming time: the mail most
    /// likely reschedules it. Past or finished interviews are earlier rounds, so the mail is a new round.</summary>
    private static JobInterview? RescheduleTarget(
        IReadOnlyList<JobInterview> interviews,
        JobInterviewSuggestion suggestion,
        DateTimeOffset now) =>
        interviews
            .Where(item => item.Status is not (JobInterviewStatus.Finished or JobInterviewStatus.NotBilled)
                && (item.ScheduledAt is null || item.ScheduledAt > now || item.Status == JobInterviewStatus.Cancelled)
                && SuggestionMatches(item, suggestion))
            .OrderByDescending(item => item.CreatedAt)
            .FirstOrDefault();

    private async Task<JobInterview?> FindDuplicateAsync(
        Guid userId,
        InterviewSaveRequest request,
        CancellationToken cancellationToken)
    {
        var key = (request.ListingKey ?? string.Empty).Trim();
        var company = (request.Company ?? string.Empty).Trim();
        var position = (request.Position ?? string.Empty).Trim();
        if (key.Length > 0 && company.Length == 0)
        {
            var profiles = await ProfilesAsync(userId, cancellationToken);
            var row = (await RowsAsync(userId, profiles, cancellationToken))
                .FirstOrDefault(item => item.ProfileId == request.ProfileId && item.ListingKey == key);
            company = row?.Company ?? string.Empty;
            position = row?.Position ?? position;
        }

        return (await _interviews.ListAsync(userId, cancellationToken))
            .Where(item => item.Status != JobInterviewStatus.Cancelled)
            .FirstOrDefault(item =>
                InterviewDuplicates.SameRole(item.ProfileId, item.ListingKey, item.CompanyName, item.Position, request.ProfileId, key, company, position)
                && InterviewDuplicates.SameSlot(item.ScheduledAt, request.ScheduledAt));
    }

    private static string MergeNotes(string kept, string? other)
    {
        var extra = (other ?? string.Empty).Trim();
        if (extra.Length == 0 || kept.Contains(extra, StringComparison.OrdinalIgnoreCase))
        {
            return kept;
        }

        return kept.Trim().Length == 0 ? extra : $"{kept.Trim()}\n{extra}";
    }

    private async Task<InterviewDto> FindAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var board = await GetBoardAsync(userId, cancellationToken);
        return board.Interviews.First(item => item.Id == id);
    }

    private async Task<Dictionary<Guid, InterviewProfileDto>> ProfilesAsync(Guid userId, CancellationToken cancellationToken)
    {
        return (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id, item => new InterviewProfileDto(item.Id, item.Title));
    }

    private async Task<IReadOnlyList<InterviewRowOptionDto>> RowsAsync(
        Guid userId,
        IReadOnlyDictionary<Guid, InterviewProfileDto> profiles,
        CancellationToken cancellationToken)
    {
        var codes = (await _identities.EnsureAsync(userId, cancellationToken))
            .ToDictionary(item => (item.ProfileId, item.ListingKey), item => item.Code);
        return (await _projections.ListByUserAsync(userId, cancellationToken))
            .Where(row => row.ProfileId is Guid id
                && profiles.ContainsKey(id)
                && row.ListingKey.Length > 0
                && (row.Source == JobListingProjectionSources.ProfileMain || row.Source == JobListingProjectionSources.ProfileArchive))
            .OrderBy(row => row.Source == JobListingProjectionSources.ProfileMain ? 0 : 1)
            .ThenByDescending(row => row.RowNumber)
            .Select(row => new InterviewRowOptionDto(
                row.ProfileId!.Value,
                profiles[row.ProfileId!.Value].Title,
                row.ListingKey,
                codes.GetValueOrDefault((row.ProfileId!.Value, row.ListingKey)) ?? string.Empty,
                row.CompanyName,
                row.Position,
                row.Link,
                row.Status,
                row.Source == JobListingProjectionSources.ProfileArchive ? row.ArchiveTab : string.Empty,
                null))
            .ToList();
    }

    /// <summary>Rows whose company matches the mail's, best first: exact before close, then the closest title,
    /// Applied rows and the main tab first. When the mail names no company (or none matches), the sender's own
    /// domain is tried ("ecmc.org" → ECMC). When that finds nothing either (a scheduling service such as
    /// Cronofy or Calendly, or an agency), rows with the same or a nearly identical job title are offered.</summary>
    public static IReadOnlyList<InterviewRowOptionDto> Candidates(
        IReadOnlyList<InterviewRowOptionDto> rows,
        string company,
        string position,
        string fromAddress)
    {
        var found = CompanyCandidates(rows, company, position);
        if (found.Count == 0)
        {
            found = CompanyCandidates(rows, MailSenderCompany.FromAddress(fromAddress), position);
        }

        return found.Count > 0 ? found : TitleCandidates(rows, position);
    }

    private const double SameTitle = 0.75;

    /// <summary>Rows with the mail's job title: identical titles first, then nearly identical ones (most of the
    /// meaningful words shared). A title of a single meaningful word ("Engineer") is too vague to match on.</summary>
    private static IReadOnlyList<InterviewRowOptionDto> TitleCandidates(
        IReadOnlyList<InterviewRowOptionDto> rows,
        string position)
    {
        var title = position.Trim();
        if (ApplicationCompanyMatcher.TitleWordCount(title) < 2)
        {
            return [];
        }

        return rows
            .Select(row => (
                Row: row,
                Same: string.Equals(title, row.Position.Trim(), StringComparison.OrdinalIgnoreCase),
                Score: ApplicationCompanyMatcher.TitleSimilarity(title, row.Position)))
            .Where(item => item.Same || item.Score >= SameTitle)
            .OrderByDescending(item => item.Same)
            .ThenByDescending(item => item.Score)
            .ThenBy(item => JobApplicationTrackerService.IsApplied(item.Row.Status.Trim()) ? 0 : 1)
            .ThenBy(item => item.Row.Tab.Length == 0 ? 0 : 1)
            .Take(CandidatesPerSuggestion)
            .Select(item => item.Row with { Match = "title" })
            .ToList();
    }

    private static IReadOnlyList<InterviewRowOptionDto> CompanyCandidates(
        IReadOnlyList<InterviewRowOptionDto> rows,
        string company,
        string position)
    {
        if (company.Trim().Length == 0)
        {
            return [];
        }

        return rows
            .Select(row => (Row: row, Kind: ApplicationCompanyMatcher.Compare(company, row.Company)))
            .Where(item => item.Kind != CompanyMatchKind.None)
            .OrderByDescending(item => (int)item.Kind)
            .ThenByDescending(item => position.Length > 0 ? ApplicationCompanyMatcher.TitleSimilarity(position, item.Row.Position) : 0)
            .ThenBy(item => JobApplicationTrackerService.IsApplied(item.Row.Status.Trim()) ? 0 : 1)
            .ThenBy(item => item.Row.Tab.Length == 0 ? 0 : 1)
            .Take(CandidatesPerSuggestion)
            .Select(item => item.Row with { Match = item.Kind == CompanyMatchKind.Exact ? "exact" : "close" })
            .ToList();
    }
}
