using System.Collections.Concurrent;
using Microsoft.Extensions.Logging;
using Flexis.Application.Google;
using Flexis.Application.MailCheck;
using Flexis.Domain.JobApplication;
using Flexis.Domain.MailCheck;

namespace Flexis.Application.JobApplication;

public sealed record ApplicationProfileDto(Guid Id, string Title);

/// <summary>A profile row a mail may be about, for the mail reader.</summary>
/// <param name="Match"><c>exact</c> or <c>close</c> company match; <c>sender</c> when only the sender's domain matched.</param>
/// <param name="RoleMatch"><c>same</c>, <c>similar</c>, <c>different</c> or <c>missing</c>.</param>
public sealed record MailApplicationRowDto(
    Guid ProfileId,
    string ProfileTitle,
    string ListingKey,
    string ListingId,
    string Company,
    string Position,
    string Status,
    string Tab,
    string Link,
    string ResumeUrl,
    string Match,
    string RoleMatch);

/// <param name="State"><c>matched</c>, <c>pending</c> (company not read yet), <c>no-company</c>, <c>no-row</c> or
/// <c>not-read</c> (this kind of mail isn't read for a company).</param>
public sealed record MailApplicationDto(
    string State,
    string Company,
    string Position,
    IReadOnlyList<MailApplicationRowDto> Rows);

/// <summary>An "applied" mail and how it was tied to a row.</summary>
/// <param name="CompanySource"><c>mail</c> (named in the mail) or <c>sender</c> (only the sender's domain).</param>
/// <param name="CompanyMatch"><c>exact</c> or <c>close</c> (name variant).</param>
/// <param name="RoleMatch"><c>same</c>, <c>similar</c>, <c>different</c>, or <c>missing</c> (no role in the mail).</param>
/// <param name="TiedRows">Other rows at the same company that fit this mail just as well (0 = clear match).</param>
public sealed record ApplicationMailDto(
    Guid MailboxId,
    string MessageId,
    DateTimeOffset ReceivedAt,
    string Subject,
    string From,
    string Company,
    string Role,
    string CompanySource,
    string CompanyMatch,
    string RoleMatch,
    int TiedRows);

/// <summary>A profile sheet row with its Status history and the applied mail that confirms it.</summary>
/// <param name="Check"><c>confirmed</c>, <c>no-mail</c> (Applied, no mail), <c>not-marked</c> (mail, Status not Applied) or <c>none</c>.</param>
public sealed record ApplicationRowDto(
    string Tab,
    int RowNumber,
    string Company,
    string Position,
    string Link,
    string SalaryRange,
    string Status,
    DateTimeOffset? AddedAt,
    DateTimeOffset? MarkedAppliedAt,
    bool AppliedBeforeTracking,
    ApplicationMailDto? Mail,
    int MailCount,
    string Check,
    string ListingId = "",
    string ResumeUrl = "",
    ApplicationMailDto? Rejection = null);

/// <summary>An applied mail that matches no row.</summary>
/// <param name="Reason"><c>pending</c> (company not read yet), <c>no-company</c> (mail names none), or <c>no-row</c>.</param>
public sealed record ApplicationUnmatchedMailDto(
    Guid MailboxId,
    string MessageId,
    DateTimeOffset ReceivedAt,
    string Subject,
    string From,
    string Company,
    string Role,
    string Reason);

public sealed record ApplicationSummaryDto(
    int Rows,
    int Applied,
    int Confirmed,
    int AppliedNoMail,
    int MailNotMarked,
    int Mails,
    int MailsWithoutRow,
    int MailsPending,
    int Rejected = 0);

public sealed record ApplicationsBoardDto(
    IReadOnlyList<ApplicationProfileDto> Profiles,
    Guid? ProfileId,
    string MainTab,
    IReadOnlyList<ApplicationRowDto> Rows,
    IReadOnlyList<ApplicationUnmatchedMailDto> MailsWithoutRow,
    ApplicationSummaryDto Summary,
    DateTimeOffset? TrackingSince);

/// <summary>
/// Builds the Applications tab: every profile sheet row with when its Status became Applied, and the Mail Check
/// "applied" mail matched to it by company (AI-read from the mail, compared with <see cref="ApplicationCompanyMatcher"/>)
/// and role. Mails that fit no row are listed with the reason.
/// </summary>
public sealed class JobApplicationTrackerService
{
    private readonly IJobCatalogRepository _catalog;
    private readonly JobListingProjectionService _projections;
    private readonly IJobListingStatusRepository _statuses;
    private readonly IMailCheckProcessedMessageRepository _mails;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly ILogger<JobApplicationTrackerService> _logger;

    /// <summary>Added times read from the sheets, per user + spreadsheet, kept briefly (the page refetches often).</summary>
    private static readonly ConcurrentDictionary<(Guid UserId, string SpreadsheetId), (DateTimeOffset ReadAt, IReadOnlyDictionary<string, IReadOnlyDictionary<int, DateTimeOffset>> Tabs)> AddedCache = new();

    private static readonly TimeSpan AddedCacheTime = TimeSpan.FromMinutes(3);

    public JobApplicationTrackerService(
        IJobCatalogRepository catalog,
        JobListingProjectionService projections,
        IJobListingStatusRepository statuses,
        IMailCheckProcessedMessageRepository mails,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        ILogger<JobApplicationTrackerService> logger,
        JobListingIdentityService identities)
    {
        _identities = identities;
        _tokens = tokens;
        _sheets = sheets;
        _logger = logger;
        _catalog = catalog;
        _projections = projections;
        _statuses = statuses;
        _mails = mails;
    }

    private readonly JobListingIdentityService _identities;

    private sealed record Candidate(
        Guid ProfileId,
        string Tab,
        int RowNumber,
        string Key,
        JobListingRow Listing);

    private static string ResumeLink(string download, JobListingIdentity? identity)
    {
        var value = download.Trim();
        return value.StartsWith("http", StringComparison.OrdinalIgnoreCase) ? value : identity?.ResumeUrl ?? string.Empty;
    }

    private sealed record Match(MailCheckProcessedMessage Mail, ApplicationMailDto Dto);

    private async Task<IReadOnlyDictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>> ReadAddedAsync(
        Guid userId,
        string? spreadsheetId,
        IReadOnlyList<string> tabs,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(spreadsheetId))
        {
            return new Dictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>();
        }

        var key = (userId, spreadsheetId);
        if (AddedCache.TryGetValue(key, out var cached)
            && DateTimeOffset.UtcNow - cached.ReadAt < AddedCacheTime
            && tabs.All(cached.Tabs.ContainsKey))
        {
            return cached.Tabs;
        }

        try
        {
            var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
            var read = await _sheets.ReadProfileAddedByTabAsync(access.AccessToken, spreadsheetId, tabs, cancellationToken);
            // Tabs missing from the sheet still count as read, so the cache check above holds.
            var complete = tabs.ToDictionary(
                tab => tab,
                tab => read.TryGetValue(tab, out var rows) ? rows : new Dictionary<int, DateTimeOffset>(),
                StringComparer.Ordinal);
            AddedCache[key] = (DateTimeOffset.UtcNow, complete);
            return complete;
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            // The board still works without Added times; show stale ones if we have them.
            _logger.LogWarning(exception, "Applications: could not read Added times");
            return cached.Tabs ?? new Dictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>();
        }
    }

    private const int MailApplicationRows = 4;

    /// <summary>The application(s) a mail is about, best first: the mail's company (AI-read) against every profile
    /// row, else the sender's own domain; then the role, Applied rows and the main tab.</summary>
    public async Task<MailApplicationDto> FindForMailAsync(
        Guid userId,
        Guid mailboxId,
        string messageId,
        CancellationToken cancellationToken)
    {
        var mail = await _mails.GetTrackedAsync(userId, mailboxId, messageId, cancellationToken);
        if (mail is null)
        {
            return new MailApplicationDto("not-read", string.Empty, string.Empty, []);
        }

        var readable = MailJobDetailsService.ExtractLabels.Contains(mail.Label, StringComparer.OrdinalIgnoreCase);
        var company = mail.JobCompany.Trim();
        var role = mail.JobTitle.Trim();
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken)).ToArray();
        var candidates = new List<(Candidate Row, string ProfileTitle)>();
        foreach (var profile in profiles)
        {
            var main = await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken);
            var archives = await _projections.ListProfileArchivesAsync(userId, profile.Id, cancellationToken);
            foreach (var row in main.Concat(archives))
            {
                var listing = JobListingProjectionService.ToListingRow(row);
                if (!listing.IsEmpty)
                {
                    candidates.Add((new Candidate(
                        profile.Id,
                        row.Source == JobListingProjectionSources.ProfileArchive ? row.ArchiveTab : string.Empty,
                        row.RowNumber,
                        JobFinancialRules.ListingKey(listing),
                        listing), profile.Title));
                }
            }
        }

        var scored = new List<(Candidate Row, string ProfileTitle, string Match, int Rank)>();
        if (company.Length > 0)
        {
            foreach (var (row, title) in candidates)
            {
                var kind = ApplicationCompanyMatcher.Compare(company, row.Listing.CompanyName);
                if (kind != CompanyMatchKind.None)
                {
                    scored.Add((row, title, kind == CompanyMatchKind.Exact ? "exact" : "close", (int)kind));
                }
            }
        }

        if (scored.Count == 0 && SenderCompany(mail.FromAddress) is { } domainName)
        {
            foreach (var (row, title) in candidates)
            {
                if (ApplicationCompanyMatcher.Compare(domainName, row.Listing.CompanyName) == CompanyMatchKind.Exact)
                {
                    scored.Add((row, title, "sender", 0));
                }
            }
        }

        if (scored.Count == 0)
        {
            var state = company.Length > 0
                ? "no-row"
                : !readable ? "not-read"
                : mail.JobExtractedAt is null ? "pending"
                : "no-company";
            return new MailApplicationDto(state, company, role, []);
        }

        var identities = (await _identities.EnsureAsync(userId, cancellationToken))
            .ToDictionary(item => (item.ProfileId, item.ListingKey));
        var rows = scored
            .Select(item => (
                item.Row,
                item.ProfileTitle,
                item.Match,
                item.Rank,
                Role: role.Length == 0 ? -1d : ApplicationCompanyMatcher.TitleSimilarity(role, item.Row.Listing.Position)))
            .OrderByDescending(item => item.Rank)
            .ThenByDescending(item => item.Role)
            .ThenByDescending(item => IsApplied(item.Row.Listing.Status.Trim()))
            .ThenBy(item => item.Row.Tab.Length == 0 ? 0 : 1)
            .ThenByDescending(item => item.Row.RowNumber)
            .Take(MailApplicationRows)
            .Select(item =>
            {
                identities.TryGetValue((item.Row.ProfileId, item.Row.Key), out var identity);
                return new MailApplicationRowDto(
                    item.Row.ProfileId,
                    item.ProfileTitle,
                    item.Row.Key,
                    identity?.Code ?? string.Empty,
                    item.Row.Listing.CompanyName,
                    item.Row.Listing.Position,
                    item.Row.Listing.Status.Trim(),
                    item.Row.Tab,
                    item.Row.Listing.Link,
                    ResumeLink(item.Row.Listing.Download, identity),
                    item.Match,
                    role.Length == 0 ? "missing"
                        : item.Role >= 0.99 ? "same"
                        : item.Role >= 0.5 ? "similar"
                        : "different");
            })
            .ToList();
        return new MailApplicationDto("matched", company, role, rows);
    }

    public async Task<ApplicationsBoardDto> GetAsync(Guid userId, Guid? profileId, CancellationToken cancellationToken)
    {
        var profiles = (await _catalog.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .OrderBy(item => item.Title, StringComparer.OrdinalIgnoreCase)
            .ToArray();
        var selected = profiles.FirstOrDefault(item => item.Id == profileId) ?? profiles.FirstOrDefault();

        // Every row of every profile (main and archive tabs) can be the one a mail is about.
        var candidates = new List<Candidate>();
        var added = new Dictionary<(Guid ProfileId, string Tab), IReadOnlyDictionary<int, DateTimeOffset>>();
        foreach (var profile in profiles)
        {
            var main = await _projections.ListProfileMainAsync(userId, profile.Id, cancellationToken);
            var archives = await _projections.ListProfileArchivesAsync(userId, profile.Id, cancellationToken);
            foreach (var row in main.Concat(archives))
            {
                var listing = JobListingProjectionService.ToListingRow(row);
                if (listing.IsEmpty)
                {
                    continue;
                }

                candidates.Add(new Candidate(
                    profile.Id,
                    row.Source == JobListingProjectionSources.ProfileArchive ? row.ArchiveTab : string.Empty,
                    row.RowNumber,
                    JobFinancialRules.ListingKey(listing),
                    listing));
            }

            if (profile.Id == selected?.Id)
            {
                var mainTab = JobSheetNames.ProfileMainTab(profile.Title);
                var archiveTabs = archives.Select(row => row.ArchiveTab).Where(tab => tab.Length > 0).Distinct().ToArray();
                var times = await ReadAddedAsync(userId, profile.SpreadsheetId, [mainTab, .. archiveTabs], cancellationToken);
                foreach (var (tab, rowsByNumber) in times)
                {
                    added[(profile.Id, tab == mainTab ? string.Empty : tab)] = rowsByNumber;
                }
            }
        }

        var mails = (await _mails.ListByLabelsAsync(userId, MailJobDetailsService.Labels, cancellationToken))
            .OrderBy(item => item.ReceivedAt ?? item.ProcessedAt)
            .ToArray();
        var matches = new Dictionary<Candidate, List<Match>>();
        var unmatched = new List<ApplicationUnmatchedMailDto>();
        foreach (var mail in mails)
        {
            var (match, row, reason) = MatchMail(mail, candidates, matches);
            if (match is null || row is null)
            {
                unmatched.Add(new ApplicationUnmatchedMailDto(
                    mail.MailConnectionId,
                    mail.MessageId,
                    mail.ReceivedAt ?? mail.ProcessedAt,
                    mail.Subject,
                    mail.FromAddress,
                    mail.JobCompany,
                    mail.JobTitle,
                    reason));
                continue;
            }

            if (!matches.TryGetValue(row, out var list))
            {
                list = [];
                matches[row] = list;
            }

            list.Add(new Match(mail, match));
        }

        // Rejection mails: tied to their row the same way, preferring rows not yet rejected by another mail.
        var rejections = new Dictionary<Candidate, List<Match>>();
        foreach (var mail in (await _mails.ListByLabelsAsync(userId, RejectionLabels, cancellationToken))
            .OrderBy(item => item.ReceivedAt ?? item.ProcessedAt))
        {
            var (match, row, _) = MatchMail(mail, candidates, rejections);
            if (match is null || row is null)
            {
                continue;
            }

            if (!rejections.TryGetValue(row, out var list))
            {
                list = [];
                rejections[row] = list;
            }

            list.Add(new Match(mail, match));
        }

        // When each row's Status became Applied (first time Flexis saw it).
        var events = await _statuses.ListEventsSinceAsync(userId, DateTimeOffset.MinValue, cancellationToken);
        var appliedAt = events
            .Where(item => string.Equals(item.Status, "Applied", StringComparison.OrdinalIgnoreCase))
            .GroupBy(item => (item.ProfileId, item.ListingKey))
            .ToDictionary(group => group.Key, group => group.Min(item => item.OccurredAt));
        var trackingSince = events.Count > 0 ? events.Min(item => item.OccurredAt) : (DateTimeOffset?)null;

        var identityByKey = (await _identities.EnsureAsync(userId, cancellationToken))
            .ToDictionary(item => (item.ProfileId, item.ListingKey));
        var rows = new List<ApplicationRowDto>();
        if (selected is not null)
        {
            foreach (var candidate in candidates
                .Where(item => item.ProfileId == selected.Id)
                .OrderBy(item => item.Tab.Length == 0 ? 0 : 1)
                .ThenBy(item => item.Tab, StringComparer.OrdinalIgnoreCase)
                .ThenBy(item => item.RowNumber))
            {
                var status = candidate.Listing.Status.Trim();
                var applied = IsApplied(status);
                matches.TryGetValue(candidate, out var rowMails);
                var first = rowMails?.OrderBy(item => item.Dto.ReceivedAt).First().Dto;
                var marked = appliedAt.TryGetValue((candidate.ProfileId, candidate.Key), out var at) ? at : (DateTimeOffset?)null;
                var check = (applied, first is not null) switch
                {
                    (true, true) => "confirmed",
                    (true, false) => "no-mail",
                    (false, true) => "not-marked",
                    _ => "none"
                };
                rows.Add(new ApplicationRowDto(
                    candidate.Tab,
                    candidate.RowNumber,
                    candidate.Listing.CompanyName,
                    candidate.Listing.Position,
                    candidate.Listing.Link,
                    JobSalary.FromJd(candidate.Listing.Jd),
                    status,
                    added.TryGetValue((candidate.ProfileId, candidate.Tab), out var tabAdded)
                        && tabAdded.TryGetValue(candidate.RowNumber, out var addedAt)
                            ? addedAt
                            : null,
                    marked,
                    applied && marked is null,
                    first,
                    rowMails?.Count ?? 0,
                    check,
                    identityByKey.TryGetValue((candidate.ProfileId, candidate.Key), out var identity) ? identity.Code : string.Empty,
                    ResumeLink(candidate.Listing.Download, identity),
                    rejections.TryGetValue(candidate, out var rejected)
                        ? rejected.OrderByDescending(item => item.Dto.ReceivedAt).First().Dto
                        : null));
            }
        }

        var summary = new ApplicationSummaryDto(
            rows.Count,
            rows.Count(row => IsApplied(row.Status)),
            rows.Count(row => row.Check == "confirmed"),
            rows.Count(row => row.Check == "no-mail"),
            rows.Count(row => row.Check == "not-marked"),
            mails.Length,
            unmatched.Count(item => item.Reason != "pending"),
            unmatched.Count(item => item.Reason == "pending"),
            rows.Count(row => row.Rejection is not null));
        return new ApplicationsBoardDto(
            profiles.Select(item => new ApplicationProfileDto(item.Id, item.Title)).ToArray(),
            selected?.Id,
            selected is null ? string.Empty : JobSheetNames.ProfileMainTab(selected.Title),
            rows,
            unmatched.OrderByDescending(item => item.ReceivedAt).ToArray(),
            summary,
            trackingSince);
    }

    /// <summary>Applied, or a later stage of an application (Interview, Offer, Rejected…).</summary>
    internal static bool IsApplied(string status)
    {
        return status.Length > 0
            && !string.Equals(status, "Invalid", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(status, "Expired", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(status, "Other", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(status, "Skip", StringComparison.OrdinalIgnoreCase)
            && !string.Equals(status, "Skipped", StringComparison.OrdinalIgnoreCase);
    }

    private static (ApplicationMailDto? Match, Candidate? Row, string Reason) MatchMail(
        MailCheckProcessedMessage mail,
        IReadOnlyList<Candidate> candidates,
        IReadOnlyDictionary<Candidate, List<Match>> taken)
    {
        if (mail.JobExtractedAt is null)
        {
            return (null, null, "pending");
        }

        var company = mail.JobCompany.Trim();
        var source = "mail";
        var scored = new List<(Candidate Row, CompanyMatchKind Kind)>();
        if (company.Length > 0)
        {
            foreach (var row in candidates)
            {
                var kind = ApplicationCompanyMatcher.Compare(company, row.Listing.CompanyName);
                if (kind != CompanyMatchKind.None)
                {
                    scored.Add((row, kind));
                }
            }
        }

        // No company in the mail (or none that fits a row): the sender's own domain can still name the employer,
        // but only an exact fit counts ("acmehealth.com" = "Acme Health"), never ATS or mail-service domains.
        if (scored.Count == 0 && SenderCompany(mail.FromAddress) is { } domainName)
        {
            foreach (var row in candidates)
            {
                if (ApplicationCompanyMatcher.Compare(domainName, row.Listing.CompanyName) == CompanyMatchKind.Exact)
                {
                    scored.Add((row, CompanyMatchKind.Exact));
                }
            }

            if (scored.Count > 0)
            {
                source = "sender";
            }
        }

        if (scored.Count == 0)
        {
            return (null, null, company.Length == 0 ? "no-company" : "no-row");
        }

        // Best company fit first, then the role, then rows marked Applied, rows without a mail yet, the main tab.
        var role = mail.JobTitle.Trim();
        var ranked = scored
            .Select(item => (
                item.Row,
                item.Kind,
                Role: role.Length == 0 ? -1d : ApplicationCompanyMatcher.TitleSimilarity(role, item.Row.Listing.Position)))
            .OrderByDescending(item => item.Kind)
            .ThenByDescending(item => item.Role)
            .ThenByDescending(item => IsApplied(item.Row.Listing.Status.Trim()))
            .ThenBy(item => taken.ContainsKey(item.Row))
            .ThenBy(item => item.Row.Tab.Length == 0 ? 0 : 1)
            .ThenByDescending(item => item.Row.RowNumber)
            .ToArray();
        var best = ranked[0];
        var tied = ranked.Skip(1).Count(item => item.Kind == best.Kind && Math.Abs(item.Role - best.Role) < 0.01);
        var roleMatch = role.Length == 0
            ? "missing"
            : best.Role >= 0.75 ? "same" : best.Role >= 0.4 ? "similar" : "different";
        var dto = new ApplicationMailDto(
            mail.MailConnectionId,
            mail.MessageId,
            mail.ReceivedAt ?? mail.ProcessedAt,
            mail.Subject,
            mail.FromAddress,
            company,
            role,
            source,
            best.Kind == CompanyMatchKind.Exact ? "exact" : "close",
            roleMatch,
            tied);
        return (dto, best.Row, string.Empty);
    }

    private static readonly HashSet<string> ServiceDomains = new(StringComparer.Ordinal)
    {
        "gmail", "googlemail", "outlook", "hotmail", "live", "msn", "yahoo", "icloud", "me", "aol", "proton", "protonmail",
        "greenhouse", "greenhousemail", "lever", "workday", "myworkday", "myworkdayjobs", "icims", "ashbyhq", "ashby",
        "smartrecruiters", "smartrecruitersmail", "jobvite", "taleo", "successfactors", "sapsf", "bamboohr", "workable",
        "workablemail", "breezy", "breezyhr", "jazzhr", "applytojob", "rippling", "ripplingmail", "dover", "indeed",
        "indeedemail", "linkedin", "ziprecruiter", "glassdoor", "wellfound", "angellist", "dice", "hired", "jobright",
        "paylocity", "ultipro", "ukg", "adp", "recruitee", "teamtailor", "pinpointhq", "gem", "paycom", "paycomonline",
        "oraclecloud", "oracle", "avature", "eightfold", "phenom", "phenompeople", "csod", "cornerstoneondemand",
        "sendgrid", "mailgun", "amazonses", "hubspot", "mailchimp", "notifications", "noreply", "careers", "jobs",
        "email", "mail", "hrmdirect", "trinethire", "comeet", "personio", "recruiterbox", "jobscore", "freshteam",
        "zohorecruit", "zoho", "manatal", "hiringthing", "clearcompany", "isolvedhire", "paradox", "fountain"
    };

    /// <summary>The company part of the sender's domain ("jobs@mail.acme-health.com" → "acme-health"), if not a service.</summary>
    public static readonly IReadOnlyCollection<string> RejectionLabels = ["rejected"];

    /// <summary>The employer a sender's own domain names ("acmehealth.com" → "acmehealth"), never ATS domains.</summary>
    internal static string? SenderCompany(string from)
    {
        var at = from.LastIndexOf('@');
        if (at < 0)
        {
            return null;
        }

        var domain = new string(from[(at + 1)..].TakeWhile(ch => char.IsLetterOrDigit(ch) || ch is '.' or '-').ToArray())
            .ToLowerInvariant();
        var parts = domain.Split('.', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length < 2)
        {
            return null;
        }

        // acme.com → acme, acme.co.uk → acme
        var index = parts.Length - 2;
        if (parts.Length >= 3 && parts[^1].Length == 2 && parts[^2] is "co" or "com" or "org" or "net" or "ac")
        {
            index = parts.Length - 3;
        }

        var name = parts[index];
        if (parts.Any(part => ServiceDomains.Contains(part.Replace("-", string.Empty, StringComparison.Ordinal))))
        {
            return null;
        }

        return name.Length >= 3 ? name.Replace('-', ' ') : null;
    }
}
