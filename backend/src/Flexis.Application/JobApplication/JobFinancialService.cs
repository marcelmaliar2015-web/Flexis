using System.Collections.Concurrent;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication;

public sealed class JobFinancialService
{
    public const int HistoryHours = 24 * 14;
    public const int StatisticsHistoryHours = 24 * 93;
    private static readonly TimeSpan BoardCacheTtl = TimeSpan.FromMinutes(10);
    private static readonly TimeSpan DropdownCheckTtl = TimeSpan.FromHours(12);
    private static readonly ConcurrentDictionary<Guid, (DateTimeOffset At, DateTimeOffset DayStart, JobFinancialBoardDto Board)> BoardCache = new();
    // The browser's time zone, remembered per group so calls without one (invoices) use the same "today".
    private static readonly ConcurrentDictionary<Guid, string> ClientTimeZones = new();
    private static readonly ConcurrentDictionary<string, DateTimeOffset> DropdownCheckedAt = new(StringComparer.Ordinal);

    private readonly IJobFinancialSettingsRepository _settings;
    private readonly IJobFinancialSnapshotRepository _snapshots;
    private readonly IJobProfileStatisticsSnapshotRepository _profileSnapshots;
    private readonly IJobListingCopyRepository _copies;
    private readonly IJobListingStatusRepository _statuses;
    private readonly IJobPipelineRepository _entries;
    private readonly IJobCatalogRepository _items;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly JobListingProjectionService _projections;
    private readonly JobApplicationActivity _activity;
    private readonly IJobInterviewRepository _interviews;
    private readonly Flexis.Application.Ai.AiDailyLimitService _days;

    public JobFinancialService(
        IJobFinancialSettingsRepository settings,
        IJobFinancialSnapshotRepository snapshots,
        IJobProfileStatisticsSnapshotRepository profileSnapshots,
        IJobListingCopyRepository copies,
        IJobListingStatusRepository statuses,
        IJobPipelineRepository entries,
        IJobCatalogRepository items,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        JobListingProjectionService projections,
        JobApplicationActivity activity,
        IJobInterviewRepository interviews,
        Flexis.Application.Ai.AiDailyLimitService days)
    {
        _interviews = interviews;
        _days = days;
        _settings = settings;
        _snapshots = snapshots;
        _profileSnapshots = profileSnapshots;
        _copies = copies;
        _statuses = statuses;
        _entries = entries;
        _items = items;
        _tokens = tokens;
        _sheets = sheets;
        _projections = projections;
        _activity = activity;
    }

    public static void InvalidateBoardCache(Guid userId)
    {
        BoardCache.TryRemove(userId, out _);
    }

    public async Task<JobFinancialSettings> GetOrCreateSettingsAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var existing = await _settings.GetByUserIdAsync(userId, cancellationToken);
        if (existing is not null)
        {
            return existing;
        }

        var created = JobFinancialSettings.Create(userId);
        await _settings.AddAsync(created, cancellationToken);
        await _settings.SaveChangesAsync(cancellationToken);
        return created;
    }

    public async Task<JobFinancialBoardDto> GetBoardAsync(
        Guid userId,
        CancellationToken cancellationToken,
        string? timeZone = null)
    {
        var board = await BuildBoardAsync(userId, cancellationToken, timeZone);
        await CaptureSnapshotsAsync(userId, board, cancellationToken);
        var history = await ListHistoryAsync(userId, cancellationToken);
        return board with { History = history };
    }

    /// <summary>The priced board without snapshot/history work (same 10-minute cache as the Financial tab).</summary>
    internal Task<JobFinancialBoardDto> GetPricingBoardAsync(Guid userId, CancellationToken cancellationToken)
    {
        return BuildBoardAsync(userId, cancellationToken);
    }

    public async Task<JobStatisticsBoardDto> GetStatisticsAsync(
        Guid userId,
        CancellationToken cancellationToken,
        string? timeZone = null)
    {
        var board = await BuildBoardAsync(userId, cancellationToken, timeZone);
        await CaptureSnapshotsAsync(userId, board, cancellationToken);
        var profiles = DeduplicateProfiles(board.Rows);
        var history = await ListProfileHistoryAsync(userId, profiles, cancellationToken);
        return new JobStatisticsBoardDto(
            profiles,
            history,
            profiles.Sum(item => item.Applied),
            profiles.Sum(item => item.Interviews),
            profiles.Sum(item => item.Unapplied),
            profiles.Sum(item => item.Ready),
            profiles.Sum(item => item.NotReady),
            profiles.Sum(item => item.Total),
            profiles.Sum(item => item.Price),
            profiles.Sum(item => item.TodayApplied),
            profiles.Sum(item => item.TodayInterviews),
            profiles.Sum(item => item.TodayUnapplied),
            profiles.Sum(item => item.TodayReady),
            profiles.Sum(item => item.TodayNotReady),
            profiles.Sum(item => item.TodayTotal),
            profiles.Sum(item => item.TodayPrice));
    }

    public async Task<IReadOnlyList<JobFinancialSnapshotDto>> GetHistoryAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        return await ListHistoryAsync(userId, cancellationToken);
    }

    public async Task<JobFinancialDefaultsDto> UpdateDefaultsAsync(
        Guid userId,
        JobFinancialRatesRequest request,
        CancellationToken cancellationToken)
    {
        var applyRate = JobFinancialRules.NormalizeRate(request.ApplyRate, "Apply rate");
        var bonusRate = JobFinancialRules.NormalizeRate(request.BonusRate, "Bonus rate");
        var settings = await GetOrCreateSettingsAsync(userId, cancellationToken);
        settings.SetRates(applyRate, bonusRate);
        await _settings.SaveChangesAsync(cancellationToken);
        await _activity.WriteAsync(
            userId,
            "financial",
            "defaults",
            "Updated default apply and bonus rates",
            $"New pipeline rows will use apply rate {applyRate} and bonus rate {bonusRate}. Existing rows keep their own rates.",
            cancellationToken);
        return new JobFinancialDefaultsDto(applyRate, bonusRate);
    }

    public async Task<JobFinancialRowDto> UpdateRatesAsync(
        Guid userId,
        Guid entryId,
        JobFinancialRatesRequest request,
        CancellationToken cancellationToken)
    {
        var applyRate = JobFinancialRules.NormalizeRate(request.ApplyRate, "Apply rate");
        var bonusRate = JobFinancialRules.NormalizeRate(request.BonusRate, "Bonus rate");
        var entry = await _entries.GetByIdAsync(userId, entryId, cancellationToken)
            ?? throw new NotFoundException("Pipeline entry was not found.");
        entry.SetRates(applyRate, bonusRate);
        await _entries.SaveChangesAsync(cancellationToken);
        var profiles = (await _items.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id);
        var sources = (await _items.ListAsync(userId, JobCatalogKind.Source, cancellationToken))
            .ToDictionary(item => item.Id);
        var profileTitle = profiles.TryGetValue(entry.ProfileId, out var profile)
            ? profile.Title
            : "Unknown profile";
        var sourceTitle = sources.TryGetValue(entry.SourceId, out var source)
            ? source.Title
            : "Unknown source";
        await _activity.WriteAsync(
            userId,
            "financial",
            "rates",
            $"Updated rates for {profileTitle}",
            $"{profileTitle} · {sourceTitle} · {entry.LocationName}. Apply rate set to {applyRate}. Bonus rate set to {bonusRate}.",
            cancellationToken);
        var board = await GetBoardAsync(userId, cancellationToken);
        return board.Rows.FirstOrDefault(row => row.EntryId == entryId)
            ?? throw new NotFoundException("Pipeline entry was not found.");
    }

    private async Task<JobFinancialBoardDto> BuildBoardAsync(
        Guid userId,
        CancellationToken cancellationToken,
        string? timeZone = null)
    {
        var dayStart = await DayStartAsync(userId, timeZone, cancellationToken);
        if (BoardCache.TryGetValue(userId, out var cached)
            && DateTimeOffset.UtcNow - cached.At < BoardCacheTtl
            && cached.DayStart == dayStart)
        {
            return cached.Board;
        }

        var defaults = await GetOrCreateSettingsAsync(userId, cancellationToken);
        var stored = await _entries.ListAsync(userId, cancellationToken);
        var profiles = (await _items.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id);
        var sources = (await _items.ListAsync(userId, JobCatalogKind.Source, cancellationToken))
            .ToDictionary(item => item.Id);

        GoogleSheetAccess? access = null;
        try
        {
            access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        }
        catch (ValidationFailedException)
        {
        }
        catch (GoogleOAuthException)
        {
        }

        if (access is not null)
        {
            var projected = await _projections.ListByUserAsync(userId, cancellationToken);
            if (projected.Count == 0)
            {
                await _projections.SyncDirtyAsync(userId, cancellationToken);
            }
        }

        var dropdownDone = new HashSet<string>(StringComparer.Ordinal);
        var listingCache = new Dictionary<Guid, ProfileFinancialCounts>();
        // Interviews come from Job Application → Interviews: only finished ones count, never cancelled ones.
        var finished = (await _interviews.ListAsync(userId, cancellationToken))
            .Where(item => item.Status == JobInterviewStatus.Finished)
            .ToList();
        var finishedInterviews = finished
            .GroupBy(item => item.ProfileId)
            .ToDictionary(group => group.Key, group => group.Select(item => item.ListingKey).ToArray());
        var interviewCache = new Dictionary<Guid, (int Current, int Today, int Archived)>();
        var rows = new List<JobFinancialRowDto>(stored.Count);
        foreach (var entry in stored)
        {
            rows.Add(await ToRowAsync(
                userId,
                entry,
                profiles,
                sources,
                access,
                dropdownDone,
                listingCache,
                finishedInterviews,
                interviewCache,
                dayStart,
                cancellationToken));
        }

        await _statuses.SaveChangesAsync(cancellationToken);

        // Today's applies and money are what was done today (after this refresh saved its status changes):
        // rows marked Applied since midnight in the group's time zone, and interviews finished today.
        var today = await TodayActivityAsync(userId, dayStart, finished, cancellationToken);
        rows = rows
            .Select(row =>
            {
                var applied = today.AppliedByProfile.GetValueOrDefault(row.ProfileId);
                var interviews = today.InterviewsByProfile.GetValueOrDefault(row.ProfileId);
                return row with
                {
                    TodayApplied = applied,
                    TodayInterviews = interviews,
                    TodayPrice = JobFinancialRules.Price(applied, interviews, row.ApplyRate, row.BonusRate),
                };
            })
            .ToList();

        // Each pipeline row reports its whole profile sheet, so two rows on one profile (two sources) would count the
        // same sheet twice. Totals use one row per profile (the first row's rates win, as on invoices).
        var profileRows = rows.GroupBy(row => row.ProfileId).Select(group => group.First()).ToList();
        var board = new JobFinancialBoardDto(
            new JobFinancialDefaultsDto(defaults.ApplyRate, defaults.BonusRate),
            rows,
            profileRows.Sum(row => row.Price),
            profileRows.Sum(row => row.Total),
            profileRows.Sum(row => row.Ready),
            profileRows.Sum(row => row.NotReady),
            profileRows.Sum(row => row.Applied),
            profileRows.Sum(row => row.Interviews),
            profileRows.Sum(row => row.Unapplied),
            profileRows.Sum(row => row.TodayPrice),
            profileRows.Sum(row => row.TodayTotal),
            profileRows.Sum(row => row.TodayReady),
            profileRows.Sum(row => row.TodayNotReady),
            profileRows.Sum(row => row.TodayApplied),
            profileRows.Sum(row => row.TodayInterviews),
            profileRows.Sum(row => row.TodayUnapplied),
            profileRows.Sum(row => row.ArchivedPrice),
            profileRows.Sum(row => row.ArchivedTotal),
            profileRows.Sum(row => row.ArchivedReady),
            profileRows.Sum(row => row.ArchivedNotReady),
            profileRows.Sum(row => row.ArchivedApplied),
            profileRows.Sum(row => row.ArchivedInterviews),
            profileRows.Sum(row => row.ArchivedUnapplied),
            profileRows.Sum(row => row.LifetimePrice),
            profileRows.Sum(row => row.LifetimeTotal),
            profileRows.Sum(row => row.LifetimeReady),
            profileRows.Sum(row => row.LifetimeNotReady),
            profileRows.Sum(row => row.LifetimeApplied),
            profileRows.Sum(row => row.LifetimeInterviews),
            profileRows.Sum(row => row.LifetimeUnapplied),
            []);
        BoardCache[userId] = (DateTimeOffset.UtcNow, dayStart, board);
        return board;
    }

    private sealed record ProfileFinancialCounts(
        int CurrentTotal,
        int CurrentReady,
        int CurrentNotReady,
        int CurrentApplied,
        int CurrentInterviews,
        int CurrentUnapplied,
        int TodayTotal,
        int TodayReady,
        int TodayNotReady,
        int TodayApplied,
        int TodayInterviews,
        int TodayUnapplied,
        int ArchivedTotal,
        int ArchivedReady,
        int ArchivedNotReady,
        int ArchivedApplied,
        int ArchivedInterviews,
        int ArchivedUnapplied);

    private async Task<JobFinancialRowDto> ToRowAsync(
        Guid userId,
        JobPipelineEntry entry,
        IReadOnlyDictionary<Guid, JobCatalogItem> profiles,
        IReadOnlyDictionary<Guid, JobCatalogItem> sources,
        GoogleSheetAccess? access,
        HashSet<string> dropdownDone,
        Dictionary<Guid, ProfileFinancialCounts> listingCache,
        IReadOnlyDictionary<Guid, string[]> finishedInterviews,
        Dictionary<Guid, (int Current, int Today, int Archived)> interviewCache,
        DateTimeOffset dayStart,
        CancellationToken cancellationToken)
    {
        var profileTitle = profiles.TryGetValue(entry.ProfileId, out var profile)
            ? profile.Title
            : "Unknown profile";
        var sourceTitle = sources.TryGetValue(entry.SourceId, out var source)
            ? source.Title
            : "Unknown source";
        var sourceLabel = $"{sourceTitle} · {entry.LocationName}";
        var currentTotal = 0;
        var currentReady = 0;
        var currentNotReady = 0;
        var currentApplied = 0;
        var currentInterviews = 0;
        var currentUnapplied = 0;
        var todayTotal = 0;
        var todayReady = 0;
        var todayNotReady = 0;
        var todayApplied = 0;
        var todayInterviews = 0;
        var todayUnapplied = 0;
        var archivedTotal = 0;
        var archivedReady = 0;
        var archivedNotReady = 0;
        var archivedApplied = 0;
        var archivedInterviews = 0;
        var archivedUnapplied = 0;
        if (profile is not null)
        {
            try
            {
                if (access is not null
                    && !string.IsNullOrWhiteSpace(profile.SpreadsheetId)
                    && dropdownDone.Add(profile.SpreadsheetId)
                    && ShouldEnsureStatusDropdown(profile.SpreadsheetId))
                {
                    await _sheets.EnsureProfileStatusDropdownAsync(
                        access.AccessToken,
                        profile.SpreadsheetId,
                        cancellationToken);
                    DropdownCheckedAt[profile.SpreadsheetId] = DateTimeOffset.UtcNow;
                }

                if (!listingCache.TryGetValue(entry.ProfileId, out var counts))
                {
                    var mainProjected = await _projections.ListProfileMainAsync(
                        userId,
                        entry.ProfileId,
                        cancellationToken);
                    var mainListings = mainProjected
                        .Select(JobListingProjectionService.ToListingRow)
                        .ToList();
                    (currentTotal, currentReady, currentNotReady, currentApplied, currentInterviews, currentUnapplied) =
                        JobFinancialRules.CountStatuses(mainListings);
                    await SyncStatusEventsAsync(
                        userId,
                        entry.ProfileId,
                        mainListings,
                        cancellationToken);

                    // Rows added today: every row the Updates since midnight copied onto the main tab.
                    var todayKeys = await _copies.ListCopiedKeysSinceAsync(
                        userId,
                        entry.ProfileId,
                        dayStart,
                        cancellationToken);
                    if (todayKeys.Count > 0)
                    {
                        (todayTotal, todayReady, todayNotReady, todayApplied, todayInterviews, todayUnapplied) =
                            JobFinancialRules.CountStatuses(mainListings, todayKeys);
                    }

                    var archiveProjected = await _projections.ListProfileArchivesAsync(
                        userId,
                        entry.ProfileId,
                        cancellationToken);
                    var archivedListings = archiveProjected
                        .Select(JobListingProjectionService.ToListingRow)
                        .ToList();
                    var archived = JobFinancialRules.CountStatuses(archivedListings);
                    archivedTotal = archived.Total;
                    archivedReady = archived.Ready;
                    archivedNotReady = archived.NotReady;
                    archivedApplied = archived.Applied;
                    archivedInterviews = archived.Interviews;
                    archivedUnapplied = archived.Unapplied;

                    counts = new ProfileFinancialCounts(
                        currentTotal,
                        currentReady,
                        currentNotReady,
                        currentApplied,
                        currentInterviews,
                        currentUnapplied,
                        todayTotal,
                        todayReady,
                        todayNotReady,
                        todayApplied,
                        todayInterviews,
                        todayUnapplied,
                        archivedTotal,
                        archivedReady,
                        archivedNotReady,
                        archivedApplied,
                        archivedInterviews,
                        archivedUnapplied);
                    listingCache[entry.ProfileId] = counts;
                }

                currentTotal = counts.CurrentTotal;
                currentReady = counts.CurrentReady;
                currentNotReady = counts.CurrentNotReady;
                currentApplied = counts.CurrentApplied;
                currentInterviews = counts.CurrentInterviews;
                currentUnapplied = counts.CurrentUnapplied;
                todayTotal = counts.TodayTotal;
                todayReady = counts.TodayReady;
                todayNotReady = counts.TodayNotReady;
                todayApplied = counts.TodayApplied;
                todayInterviews = counts.TodayInterviews;
                todayUnapplied = counts.TodayUnapplied;
                archivedTotal = counts.ArchivedTotal;
                archivedReady = counts.ArchivedReady;
                archivedNotReady = counts.ArchivedNotReady;
                archivedApplied = counts.ArchivedApplied;
                archivedInterviews = counts.ArchivedInterviews;
                archivedUnapplied = counts.ArchivedUnapplied;
            }
            catch (GoogleOAuthException exception) when (IsSheetsQuotaExceeded(exception.Message))
            {
                InvalidateBoardCache(userId);
                throw;
            }
            catch (GoogleOAuthException)
            {
            }
        }

        if (!interviewCache.TryGetValue(entry.ProfileId, out var interviewCounts))
        {
            interviewCounts = await CountInterviewsAsync(
                userId,
                entry.ProfileId,
                finishedInterviews.GetValueOrDefault(entry.ProfileId) ?? [],
                cancellationToken);
            interviewCache[entry.ProfileId] = interviewCounts;
        }

        currentInterviews = interviewCounts.Current;
        archivedInterviews = interviewCounts.Archived;

        var archivedPrice = JobFinancialRules.Price(
            archivedApplied,
            archivedInterviews,
            entry.ApplyRate,
            entry.BonusRate);
        var lifetimeApplied = currentApplied + archivedApplied;
        var lifetimeInterviews = currentInterviews + archivedInterviews;
        var lifetimeUnapplied = currentUnapplied + archivedUnapplied;
        var lifetimeReady = currentReady + archivedReady;
        var lifetimeNotReady = currentNotReady + archivedNotReady;

        return new JobFinancialRowDto(
            entry.Id,
            entry.ProfileId,
            profileTitle,
            profile?.Url ?? string.Empty,
            sourceLabel,
            currentTotal,
            currentReady,
            currentNotReady,
            currentApplied,
            currentInterviews,
            currentUnapplied,
            entry.ApplyRate,
            entry.BonusRate,
            JobFinancialRules.Price(currentApplied, currentInterviews, entry.ApplyRate, entry.BonusRate),
            todayTotal,
            todayReady,
            todayNotReady,
            todayApplied,
            todayInterviews,
            todayUnapplied,
            JobFinancialRules.Price(todayApplied, todayInterviews, entry.ApplyRate, entry.BonusRate),
            archivedTotal,
            archivedReady,
            archivedNotReady,
            archivedApplied,
            archivedInterviews,
            archivedUnapplied,
            archivedPrice,
            currentTotal + archivedTotal,
            lifetimeReady,
            lifetimeNotReady,
            lifetimeApplied,
            lifetimeInterviews,
            lifetimeUnapplied,
            JobFinancialRules.Price(lifetimeApplied, lifetimeInterviews, entry.ApplyRate, entry.BonusRate));
    }

    /// <summary>
    /// Finished interviews of one profile: archived when their row is only on an archive tab, today when their row
    /// is in the latest Update batch, otherwise current (main tab, or no row).
    /// </summary>
    private async Task<(int Current, int Today, int Archived)> CountInterviewsAsync(
        Guid userId,
        Guid profileId,
        IReadOnlyList<string> listingKeys,
        CancellationToken cancellationToken)
    {
        if (listingKeys.Count == 0)
        {
            return (0, 0, 0);
        }

        var mainKeys = (await _projections.ListProfileMainAsync(userId, profileId, cancellationToken))
            .Select(item => item.ListingKey)
            .ToHashSet(StringComparer.Ordinal);
        var archiveKeys = (await _projections.ListProfileArchivesAsync(userId, profileId, cancellationToken))
            .Select(item => item.ListingKey)
            .ToHashSet(StringComparer.Ordinal);
        var archived = listingKeys.Count(key => key.Length > 0 && !mainKeys.Contains(key) && archiveKeys.Contains(key));
        // Today's interviews are counted by the day they finished (TodayActivityAsync), not here.
        return (listingKeys.Count - archived, 0, archived);
    }

    /// <summary>
    /// Midnight today in the viewer's effective time zone, which the web app sends (their own zone, else the
    /// group's, else the device's). Calls without one (invoices) reuse the last one sent; otherwise the group's
    /// zone, otherwise UTC.
    /// </summary>
    private async Task<DateTimeOffset> DayStartAsync(Guid userId, string? timeZone, CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(timeZone) && timeZone.Length <= 64 && FindZone(timeZone.Trim()) is not null)
        {
            ClientTimeZones[userId] = timeZone.Trim();
        }

        if (ClientTimeZones.TryGetValue(userId, out var clientZone) && FindZone(clientZone) is { } zone)
        {
            var localToday = TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, zone).Date;
            var start = TimeZoneInfo.ConvertTimeToUtc(DateTime.SpecifyKind(localToday, DateTimeKind.Unspecified), zone);
            return new DateTimeOffset(start, TimeSpan.Zero);
        }

        var (groupDayStart, _) = await _days.TodayAsync(userId, cancellationToken);
        return groupDayStart;
    }

    private static TimeZoneInfo? FindZone(string id)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(id);
        }
        catch (Exception exception) when (exception is TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return null;
        }
    }

    private sealed record TodayActivity(
        IReadOnlyDictionary<Guid, int> AppliedByProfile,
        IReadOnlyDictionary<Guid, int> InterviewsByProfile);

    /// <summary>
    /// Since midnight in the group's time zone: distinct rows whose Status became Applied, and finished interviews
    /// held today. Status changes are stamped when Flexis reads the sheet (every board refresh).
    /// </summary>
    /// <summary>
    /// What Applied rows and finished interviews since <paramref name="since"/> earn at each profile's current rates
    /// (the same rule as the board's Today price). For dashboard "today / this week" amounts.
    /// </summary>
    public async Task<(decimal Amount, int Applied, int Interviews)> EarnedSinceAsync(
        Guid userId,
        DateTimeOffset since,
        CancellationToken cancellationToken,
        Guid? profileId = null)
    {
        var board = await BuildBoardAsync(userId, cancellationToken);
        var finished = (await _interviews.ListAsync(userId, cancellationToken))
            .Where(item => item.Status == JobInterviewStatus.Finished)
            .ToList();
        var activity = await TodayActivityAsync(userId, since, finished, cancellationToken);
        decimal amount = 0;
        int applied = 0, interviews = 0;
        foreach (var row in board.Rows.Where(row => profileId is null || row.ProfileId == profileId).GroupBy(row => row.ProfileId).Select(group => group.First()))
        {
            var rowApplied = activity.AppliedByProfile.GetValueOrDefault(row.ProfileId);
            var rowInterviews = activity.InterviewsByProfile.GetValueOrDefault(row.ProfileId);
            amount += JobFinancialRules.Price(rowApplied, rowInterviews, row.ApplyRate, row.BonusRate);
            applied += rowApplied;
            interviews += rowInterviews;
        }

        return (amount, applied, interviews);
    }

    private async Task<TodayActivity> TodayActivityAsync(
        Guid userId,
        DateTimeOffset dayStart,
        IReadOnlyList<JobInterview> finished,
        CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var applied = (await _statuses.ListEventsSinceAsync(userId, dayStart, cancellationToken))
            .Where(item => item.OccurredAt >= dayStart
                && string.Equals(item.Status, "Applied", StringComparison.OrdinalIgnoreCase))
            .GroupBy(item => item.ProfileId)
            .ToDictionary(
                group => group.Key,
                group => group.Select(item => item.ListingKey).Distinct(StringComparer.Ordinal).Count());
        var interviews = finished
            .Where(item =>
            {
                var heldAt = item.ScheduledAt ?? item.StatusChangedAt ?? item.UpdatedAt;
                return heldAt >= dayStart && heldAt <= now;
            })
            .GroupBy(item => item.ProfileId)
            .ToDictionary(group => group.Key, group => group.Count());
        return new TodayActivity(applied, interviews);
    }

    private async Task SyncStatusEventsAsync(
        Guid userId,
        Guid profileId,
        IReadOnlyList<JobListingRow> listings,
        CancellationToken cancellationToken)
    {
        var states = await _statuses.ListStatesAsync(userId, profileId, cancellationToken);
        var byKey = states.ToDictionary(item => item.ListingKey, StringComparer.Ordinal);
        var occurredAt = DateTimeOffset.UtcNow;
        foreach (var listing in listings)
        {
            if (listing.IsEmpty)
            {
                continue;
            }

            var key = JobFinancialRules.ListingKey(listing);
            var status = listing.Status.Trim();
            if (!byKey.TryGetValue(key, out var state))
            {
                var created = JobListingStatusState.Create(userId, profileId, key, status);
                await _statuses.AddStateAsync(created, cancellationToken);
                byKey[key] = created;
                continue;
            }

            if (string.Equals(state.Status, status, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            state.SetStatus(status);
            if (JobFinancialRules.IsTrackedStatus(status))
            {
                await _statuses.AddEventAsync(
                    JobListingStatusEvent.Create(userId, profileId, key, status, occurredAt),
                    cancellationToken);
            }
        }
    }

    private async Task CaptureSnapshotsAsync(
        Guid userId,
        JobFinancialBoardDto board,
        CancellationToken cancellationToken)
    {
        var profiles = DeduplicateProfiles(board.Rows);
        var todayPrice = profiles.Sum(item => item.TodayPrice);
        var todayTotal = profiles.Sum(item => item.TodayTotal);
        var todayApplied = profiles.Sum(item => item.TodayApplied);
        var todayInterviews = profiles.Sum(item => item.TodayInterviews);
        var mainPrice = profiles.Sum(item => item.Price);
        var mainTotal = profiles.Sum(item => item.Total);
        var mainApplied = profiles.Sum(item => item.Applied);
        var mainInterviews = profiles.Sum(item => item.Interviews);
        var uniqueRows = board.Rows
            .GroupBy(row => row.ProfileId)
            .Select(group => group.First())
            .ToArray();
        var archivedPrice = uniqueRows.Sum(row => row.ArchivedPrice);
        var archivedTotal = uniqueRows.Sum(row => row.ArchivedTotal);
        var archivedApplied = uniqueRows.Sum(row => row.ArchivedApplied);
        var archivedInterviews = uniqueRows.Sum(row => row.ArchivedInterviews);
        var lifetimePrice = uniqueRows.Sum(row => row.LifetimePrice);
        var lifetimeTotal = uniqueRows.Sum(row => row.LifetimeTotal);
        var lifetimeApplied = uniqueRows.Sum(row => row.LifetimeApplied);
        var lifetimeInterviews = uniqueRows.Sum(row => row.LifetimeInterviews);
        var capturedHour = JobFinancialSnapshot.TruncateToHour(DateTimeOffset.UtcNow);
        await _snapshots.UpsertHourAsync(
            JobFinancialSnapshot.Create(
                userId,
                capturedHour,
                todayPrice,
                todayTotal,
                todayApplied,
                todayInterviews,
                mainPrice,
                mainTotal,
                mainApplied,
                mainInterviews,
                archivedPrice,
                archivedTotal,
                archivedApplied,
                archivedInterviews,
                lifetimePrice,
                lifetimeTotal,
                lifetimeApplied,
                lifetimeInterviews),
            cancellationToken);

        foreach (var profile in profiles)
        {
            await _profileSnapshots.UpsertHourAsync(
                JobProfileStatisticsSnapshot.Create(
                    userId,
                    profile.ProfileId,
                    profile.ProfileTitle,
                    capturedHour,
                    profile.TodayApplied,
                    profile.TodayInterviews,
                    profile.TodayUnapplied,
                    profile.TodayTotal,
                    profile.TodayPrice),
                cancellationToken);
        }
    }

    private static IReadOnlyList<JobStatisticsProfileDto> DeduplicateProfiles(
        IReadOnlyList<JobFinancialRowDto> rows)
    {
        return rows
            .GroupBy(row => row.ProfileId)
            .Select(group =>
            {
                var first = group.First();
                return new JobStatisticsProfileDto(
                    first.ProfileId,
                    first.ProfileTitle,
                    first.ProfileUrl,
                    first.Applied,
                    first.Interviews,
                    first.Unapplied,
                    first.Ready,
                    first.NotReady,
                    first.Total,
                    JobFinancialRules.Price(
                        first.Applied,
                        first.Interviews,
                        first.ApplyRate,
                        first.BonusRate),
                    first.TodayApplied,
                    first.TodayInterviews,
                    first.TodayUnapplied,
                    first.TodayReady,
                    first.TodayNotReady,
                    first.TodayTotal,
                    first.TodayPrice,
                    first.ApplyRate,
                    first.BonusRate);
            })
            .OrderBy(item => item.ProfileTitle, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    private async Task<IReadOnlyList<JobFinancialSnapshotDto>> ListHistoryAsync(
        Guid userId,
        CancellationToken cancellationToken)
    {
        var snapshots = await _snapshots.ListRecentAsync(userId, HistoryHours, cancellationToken);
        return snapshots
            .OrderBy(item => item.CapturedHour)
            .Select(item => new JobFinancialSnapshotDto(
                item.CapturedOn,
                item.CapturedHour,
                item.CapturedAt,
                item.TodayPrice,
                item.TodayTotal,
                item.TodayApplied,
                item.TodayInterviews,
                item.MainPrice,
                item.MainTotal,
                item.MainApplied,
                item.MainInterviews,
                item.ArchivedPrice,
                item.ArchivedTotal,
                item.ArchivedApplied,
                item.ArchivedInterviews,
                item.LifetimePrice,
                item.LifetimeTotal,
                item.LifetimeApplied,
                item.LifetimeInterviews))
            .ToArray();
    }

    private async Task<IReadOnlyList<JobStatisticsPointDto>> ListProfileHistoryAsync(
        Guid userId,
        IReadOnlyList<JobStatisticsProfileDto> profiles,
        CancellationToken cancellationToken)
    {
        var since = JobFinancialSnapshot.TruncateToHour(DateTimeOffset.UtcNow)
            .AddHours(-(StatisticsHistoryHours - 1));
        var events = await _statuses.ListEventsSinceAsync(userId, since, cancellationToken);
        var rates = profiles.ToDictionary(
            item => item.ProfileId,
            item => (item.ApplyRate, item.BonusRate, item.ProfileTitle));
        var unappliedByHour = (await _profileSnapshots.ListRecentAsync(
                userId,
                StatisticsHistoryHours,
                cancellationToken))
            .GroupBy(item => (item.ProfileId, item.CapturedHour))
            .ToDictionary(
                group => group.Key,
                group => group.OrderByDescending(item => item.CapturedAt).First().Unapplied);

        var buckets = new Dictionary<(Guid ProfileId, DateTimeOffset Hour), (int Applied, int Interviews)>();
        foreach (var statusEvent in events)
        {
            if (!JobFinancialRules.IsTrackedStatus(statusEvent.Status))
            {
                continue;
            }

            var hour = JobFinancialSnapshot.TruncateToHour(statusEvent.OccurredAt);
            var key = (statusEvent.ProfileId, hour);
            buckets.TryGetValue(key, out var counts);
            // Interviews are counted from finished interview records below, not from the sheet Status.
            if (string.Equals(statusEvent.Status, "Interview", StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            counts.Applied++;
            buckets[key] = counts;
        }

        foreach (var interview in await _interviews.ListAsync(userId, cancellationToken))
        {
            var heldAt = interview.ScheduledAt ?? interview.StatusChangedAt ?? interview.UpdatedAt;
            if (interview.Status != JobInterviewStatus.Finished || heldAt < since || heldAt > DateTimeOffset.UtcNow)
            {
                continue;
            }

            var key = (interview.ProfileId, JobFinancialSnapshot.TruncateToHour(heldAt));
            buckets.TryGetValue(key, out var counts);
            counts.Interviews++;
            buckets[key] = counts;
        }

        return buckets
            .Select(pair =>
            {
                rates.TryGetValue(pair.Key.ProfileId, out var rate);
                var title = rate.ProfileTitle ?? "Unknown profile";
                var applyRate = rate.ApplyRate;
                var bonusRate = rate.BonusRate;
                unappliedByHour.TryGetValue(pair.Key, out var unapplied);
                return new JobStatisticsPointDto(
                    pair.Key.ProfileId,
                    title,
                    DateOnly.FromDateTime(pair.Key.Hour.UtcDateTime),
                    pair.Key.Hour,
                    pair.Value.Applied,
                    pair.Value.Interviews,
                    unapplied,
                    pair.Value.Applied + pair.Value.Interviews,
                    JobFinancialRules.Price(
                        pair.Value.Applied,
                        pair.Value.Interviews,
                        applyRate,
                        bonusRate));
            })
            .OrderBy(item => item.CapturedHour)
            .ThenBy(item => item.ProfileTitle, StringComparer.OrdinalIgnoreCase)
            .ToArray();
    }

    private static bool ShouldEnsureStatusDropdown(string spreadsheetId)
    {
        if (!DropdownCheckedAt.TryGetValue(spreadsheetId, out var checkedAt))
        {
            return true;
        }

        return DateTimeOffset.UtcNow - checkedAt >= DropdownCheckTtl;
    }

    private static bool IsSheetsQuotaExceeded(string message)
    {
        return message.Contains("Quota exceeded", StringComparison.OrdinalIgnoreCase)
            || message.Contains("RATE_LIMIT", StringComparison.OrdinalIgnoreCase)
            || message.Contains("rateLimitExceeded", StringComparison.OrdinalIgnoreCase);
    }
}
