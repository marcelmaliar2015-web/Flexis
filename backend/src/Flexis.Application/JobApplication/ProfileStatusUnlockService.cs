using System.Globalization;
using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.Logging;

namespace Flexis.Application.JobApplication;

/// <summary>
/// Temporary Status unlocks on profile main tabs. An unlock is saved first; the sheet lock reads active unlocks
/// whenever it is applied, so a pipeline Update or the 10-minute lock refresh keeps the rows open until expiry.
/// A one-minute tick writes unlocks that could not be applied right away and puts the lock back when they end.
/// </summary>
public sealed class ProfileStatusUnlockService
{
    public const double MaxHours = 24 * 30;
    private const double MinHours = 0.25;
    private const int MaxRows = 10_000;
    private static readonly TimeSpan GateWait = TimeSpan.FromSeconds(5);
    private static readonly TimeSpan HistoryWindow = TimeSpan.FromDays(3);

    private readonly IProfileStatusUnlockRepository _unlocks;
    private readonly IJobCatalogRepository _items;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly JobPipelineLocks _locks;
    private readonly JobApplicationActivity _activity;
    private readonly ILogger<ProfileStatusUnlockService> _logger;

    public ProfileStatusUnlockService(
        IProfileStatusUnlockRepository unlocks,
        IJobCatalogRepository items,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        JobPipelineLocks locks,
        JobApplicationActivity activity,
        ILogger<ProfileStatusUnlockService> logger)
    {
        _unlocks = unlocks;
        _items = items;
        _tokens = tokens;
        _sheets = sheets;
        _locks = locks;
        _activity = activity;
        _logger = logger;
    }

    public async Task<ProfileStatusUnlocksDto> ListAsync(
        Guid userId,
        CancellationToken cancellationToken,
        string? notice = null)
    {
        var now = DateTimeOffset.UtcNow;
        var unlocks = await _unlocks.ListForUserAsync(userId, now - HistoryWindow, cancellationToken);
        var profiles = (await _items.ListAsync(userId, JobCatalogKind.Profile, cancellationToken))
            .ToDictionary(item => item.Id, item => item.Title);
        var items = unlocks
            .Where(unlock => profiles.ContainsKey(unlock.ProfileId))
            .Select(unlock => ToDto(unlock, profiles[unlock.ProfileId], now))
            .ToArray();
        return new ProfileStatusUnlocksDto(items, MaxHours, notice);
    }

    public async Task<ProfileStatusUnlocksDto> CreateAsync(
        Guid userId,
        ProfileStatusUnlockCreateRequest request,
        CancellationToken cancellationToken)
    {
        var hours = ValidateHours(request.Hours);
        var profile = await _items.GetByIdAsync(userId, request.ProfileId, cancellationToken);
        if (profile is null || profile.Kind != JobCatalogKind.Profile)
        {
            throw new NotFoundException("Profile was not found.");
        }

        var scope = ParseScope(request.Scope);
        var rowsLabel = string.Empty;
        var keys = Array.Empty<string>();
        var rowCount = 0;
        DateTimeOffset? addedFrom = null;
        DateTimeOffset? addedTo = null;
        var notice = string.Empty;
        switch (scope)
        {
            case ProfileStatusUnlockScope.Rows:
            {
                var wanted = ParseRows(request.Rows);
                rowsLabel = request.Rows!.Trim();
                var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
                var rows = await _sheets.ReadProfileListingRowsAsync(
                    access.AccessToken,
                    profile.SpreadsheetId,
                    JobCatalogRules.SheetTabName(profile.Title),
                    cancellationToken);
                var byNumber = rows
                    .Where(row => !row.Listing.IsEmpty)
                    .GroupBy(row => row.RowNumber)
                    .ToDictionary(group => group.Key, group => group.First());
                var matched = wanted.Where(byNumber.ContainsKey).ToArray();
                if (matched.Length == 0)
                {
                    throw new ValidationFailedException(
                        "None of those rows have a job on the profile sheet. Check the row numbers.");
                }

                keys = matched
                    .Select(number => StatusUnlockKeys.For(byNumber[number].Listing))
                    .Distinct(StringComparer.Ordinal)
                    .ToArray();
                rowCount = matched.Length;
                var skipped = wanted.Count - matched.Length;
                if (skipped > 0)
                {
                    notice = $"{skipped} of the rows you listed are empty or past the end of the sheet and were skipped. ";
                }

                break;
            }
            case ProfileStatusUnlockScope.AddedBetween:
                addedFrom = request.AddedFrom;
                addedTo = request.AddedTo;
                if (addedFrom is null && addedTo is null)
                {
                    throw new ValidationFailedException("Pick a start or an end date for the Added range.");
                }

                if (addedFrom is { } from && addedTo is { } to && to < from)
                {
                    throw new ValidationFailedException("The Added range ends before it starts.");
                }

                break;
        }

        var expiresAt = DateTimeOffset.UtcNow.AddHours(hours);
        var unlock = ProfileStatusUnlock.Create(
            userId,
            profile.Id,
            scope,
            rowsLabel,
            JsonSerializer.Serialize(keys),
            rowCount,
            addedFrom,
            addedTo,
            expiresAt);
        await _unlocks.AddAsync(unlock, cancellationToken);
        await _unlocks.SaveChangesAsync(cancellationToken);

        var applied = await TryWriteSheetAsync(userId, profile, cancellationToken);
        if (applied)
        {
            unlock.MarkApplied(DateTimeOffset.UtcNow);
            await _unlocks.SaveChangesAsync(cancellationToken);
            notice += "Status is editable on those rows now.";
        }
        else
        {
            notice += "A pipeline update is using this sheet; the unlock will be written within a minute after it finishes.";
        }

        await _activity.WriteAsync(
            userId,
            "automation",
            "status-unlock",
            $"Unlocked Status on {profile.Title} ({Describe(unlock)}) for {FormatHours(hours)}",
            $"Until {expiresAt:yyyy-MM-dd HH:mm} UTC.",
            CancellationToken.None);
        return await ListAsync(userId, cancellationToken, notice.Trim());
    }

    public async Task<ProfileStatusUnlocksDto> EndAsync(Guid userId, Guid id, CancellationToken cancellationToken)
    {
        var unlock = await _unlocks.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Unlock was not found.");
        var now = DateTimeOffset.UtcNow;
        if (!unlock.IsActive(now))
        {
            return await ListAsync(userId, cancellationToken);
        }

        unlock.EndNow(now);
        await _unlocks.SaveChangesAsync(cancellationToken);
        var profile = await _items.GetByIdAsync(userId, unlock.ProfileId, cancellationToken);
        string notice;
        if (profile is not null && await TryWriteSheetAsync(userId, profile, cancellationToken))
        {
            unlock.MarkRelocked(DateTimeOffset.UtcNow);
            await _unlocks.SaveChangesAsync(cancellationToken);
            notice = "Locked again.";
        }
        else
        {
            notice = "Ended. The sheet will lock again within a minute.";
        }

        await _activity.WriteAsync(
            userId,
            "automation",
            "status-unlock-end",
            $"Ended Status unlock on {profile?.Title ?? "profile"} ({Describe(unlock)})",
            string.Empty,
            CancellationToken.None);
        return await ListAsync(userId, cancellationToken, notice);
    }

    public async Task<ProfileStatusUnlocksDto> ExtendAsync(
        Guid userId,
        Guid id,
        ProfileStatusUnlockExtendRequest request,
        CancellationToken cancellationToken)
    {
        var hours = ValidateHours(request.Hours);
        var unlock = await _unlocks.GetAsync(userId, id, cancellationToken)
            ?? throw new NotFoundException("Unlock was not found.");
        var now = DateTimeOffset.UtcNow;
        var wasActive = unlock.IsActive(now);
        // Adds time to the current end (or to now, if it already ended); never past the maximum from now.
        var start = wasActive ? unlock.ExpiresAt : now;
        var expiresAt = start.AddHours(hours);
        var cap = now.AddHours(MaxHours);
        if (expiresAt > cap)
        {
            expiresAt = cap;
        }

        unlock.Extend(expiresAt);
        await _unlocks.SaveChangesAsync(cancellationToken);
        var notice = $"Extended by {FormatHours(hours)}. Locks again at {expiresAt:yyyy-MM-dd HH:mm} UTC.";
        if (!wasActive)
        {
            var profile = await _items.GetByIdAsync(userId, unlock.ProfileId, cancellationToken);
            if (profile is not null && await TryWriteSheetAsync(userId, profile, cancellationToken))
            {
                unlock.MarkApplied(DateTimeOffset.UtcNow);
                await _unlocks.SaveChangesAsync(cancellationToken);
            }
            else
            {
                notice += " It will be written to the sheet within a minute.";
            }
        }

        return await ListAsync(userId, cancellationToken, notice);
    }

    /// <summary>Background tick: writes pending unlocks and puts the lock back on ended ones.</summary>
    public async Task SyncSheetsAsync(CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var pending = await _unlocks.ListNeedingSheetWriteAsync(now, cancellationToken);
        foreach (var group in pending.GroupBy(unlock => (unlock.UserId, unlock.ProfileId)))
        {
            var profile = await _items.GetByIdAsync(group.Key.UserId, group.Key.ProfileId, cancellationToken);
            bool written;
            if (profile is null)
            {
                written = true;
            }
            else
            {
                try
                {
                    written = await TryWriteSheetAsync(group.Key.UserId, profile, cancellationToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogWarning(
                        "Could not update the Status unlock on profile {ProfileId}: {Message}",
                        group.Key.ProfileId,
                        exception.Message);
                    continue;
                }
            }

            if (!written)
            {
                continue;
            }

            var at = DateTimeOffset.UtcNow;
            foreach (var unlock in group)
            {
                if (unlock.IsActive(now))
                {
                    unlock.MarkApplied(at);
                }
                else
                {
                    unlock.MarkRelocked(at);
                }
            }

            await _unlocks.SaveChangesAsync(cancellationToken);
        }
    }

    /// <summary>Re-applies the profile's lock (which reads active unlocks). False when a pipeline update holds the sheet.</summary>
    private async Task<bool> TryWriteSheetAsync(Guid userId, JobCatalogItem profile, CancellationToken cancellationToken)
    {
        using var gate = await _locks.TryAcquireAsync(userId, GateWait, cancellationToken);
        if (gate is null)
        {
            return false;
        }

        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        await _sheets.ProtectWorkbookAsync(
            access.AccessToken,
            profile.SpreadsheetId,
            access.OwnerEmail,
            JobWorkbookKind.Profile,
            cancellationToken);
        return true;
    }

    private static double ValidateHours(double hours)
    {
        if (double.IsNaN(hours) || hours < MinHours || hours > MaxHours)
        {
            throw new ValidationFailedException(
                $"Choose between 15 minutes and {MaxHours / 24:0} days.");
        }

        return hours;
    }

    private static ProfileStatusUnlockScope ParseScope(string? scope)
    {
        return (scope ?? string.Empty).Trim().ToLowerInvariant() switch
        {
            "all" => ProfileStatusUnlockScope.AllRows,
            "rows" => ProfileStatusUnlockScope.Rows,
            "added" => ProfileStatusUnlockScope.AddedBetween,
            _ => throw new ValidationFailedException("Choose which rows to unlock.")
        };
    }

    /// <summary>Parses "2-40, 55, 60 - 62" into sheet row numbers (row 1 is the header).</summary>
    public static IReadOnlyList<int> ParseRows(string? text)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            throw new ValidationFailedException("Enter the row numbers to unlock, for example 2-40, 55.");
        }

        // "2 - 40" means the range 2-40, not rows 2 and 40.
        text = System.Text.RegularExpressions.Regex.Replace(text, @"\s*[-\u2013\u2014]\s*", "-");
        var rows = new SortedSet<int>();
        foreach (var raw in text.Split([',', ';', ' ', '\n'], StringSplitOptions.RemoveEmptyEntries))
        {
            var part = raw.Trim();
            if (part.Length == 0 || part == "-")
            {
                continue;
            }

            var dash = part.IndexOf('-', 1);
            if (dash > 0)
            {
                var start = ParseRowNumber(part[..dash]);
                var end = ParseRowNumber(part[(dash + 1)..]);
                if (end < start)
                {
                    (start, end) = (end, start);
                }

                if (end - start + 1 + rows.Count > MaxRows)
                {
                    throw new ValidationFailedException($"Unlock at most {MaxRows:N0} rows at once.");
                }

                for (var row = start; row <= end; row++)
                {
                    rows.Add(row);
                }
            }
            else
            {
                rows.Add(ParseRowNumber(part));
            }
        }

        if (rows.Count == 0)
        {
            throw new ValidationFailedException("Enter the row numbers to unlock, for example 2-40, 55.");
        }

        if (rows.Count > MaxRows)
        {
            throw new ValidationFailedException($"Unlock at most {MaxRows:N0} rows at once.");
        }

        return rows.ToArray();
    }

    private static int ParseRowNumber(string value)
    {
        if (!int.TryParse(value.Trim(), NumberStyles.None, CultureInfo.InvariantCulture, out var row) || row < 2)
        {
            throw new ValidationFailedException(
                $"\"{value.Trim()}\" is not a row number. Rows start at 2 (row 1 is the header).");
        }

        return row;
    }

    private static string Describe(ProfileStatusUnlock unlock) => unlock.Scope switch
    {
        ProfileStatusUnlockScope.AllRows => "all rows",
        ProfileStatusUnlockScope.Rows => $"rows {unlock.RowsLabel}",
        _ => $"rows added {unlock.AddedFrom?.ToString("yyyy-MM-dd HH:mm") ?? "any time"} to {unlock.AddedTo?.ToString("yyyy-MM-dd HH:mm") ?? "now"} UTC"
    };

    private static string FormatHours(double hours)
    {
        if (hours < 1)
        {
            return $"{hours * 60:0} minutes";
        }

        if (hours >= 48 && hours % 24 == 0)
        {
            return $"{hours / 24:0} days";
        }

        return hours == 1 ? "1 hour" : $"{hours:0.##} hours";
    }

    private static ProfileStatusUnlockDto ToDto(ProfileStatusUnlock unlock, string profileTitle, DateTimeOffset now)
    {
        return new ProfileStatusUnlockDto(
            unlock.Id,
            unlock.ProfileId,
            profileTitle,
            unlock.Scope switch
            {
                ProfileStatusUnlockScope.AllRows => "all",
                ProfileStatusUnlockScope.Rows => "rows",
                _ => "added"
            },
            unlock.RowsLabel,
            unlock.RowCount,
            unlock.AddedFrom,
            unlock.AddedTo,
            unlock.CreatedAt,
            unlock.ExpiresAt,
            unlock.IsActive(now),
            unlock.AppliedAt is not null,
            unlock.EndedEarly,
            unlock.RelockedAt);
    }
}
