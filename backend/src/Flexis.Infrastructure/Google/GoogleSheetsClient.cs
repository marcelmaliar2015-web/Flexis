using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;

namespace Flexis.Infrastructure.Google;

internal sealed class GoogleSheetsClient : IGoogleSheetsWorkspace
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private static readonly string[] StatusValues = ["Applied", "Interview", "Banned", "Invalid", "Expired", "Other"];

    private const string FlexisLockDescription = "Flexis owner lock";

    private static readonly (string Value, Color Bg, Color Fg)[] StatusColors =
    [
        ("Applied", new Color(0.910, 0.961, 0.914), new Color(0.180, 0.490, 0.196)),
        ("Interview", new Color(0.953, 0.898, 0.961), new Color(0.416, 0.106, 0.604)),
        ("Banned", new Color(0.988, 0.894, 0.925), new Color(0.678, 0.079, 0.341)),
        ("Invalid", new Color(1.0, 0.922, 0.933), new Color(0.776, 0.157, 0.157)),
        ("Expired", new Color(1.0, 0.973, 0.882), new Color(0.961, 0.498, 0.090)),
        ("Other", new Color(0.890, 0.949, 0.992), new Color(0.082, 0.396, 0.753))
    ];

    private static readonly Color ListingsHeaderBackground = new(0.055, 0.153, 0.267);

    private static readonly Color ListingsHeaderForeground = new(0.969, 0.957, 0.937);

    private static readonly Color ListingsFirstBandBackground = new(1.0, 0.988, 0.969);

    private static readonly Color ListingsSecondBandBackground = new(0.957, 0.945, 0.922);

    private readonly HttpClient _http;
    private readonly IStatusUnlockSource? _unlocks;

    public GoogleSheetsClient(HttpClient http, IStatusUnlockSource? unlocks = null)
    {
        _http = http;
        _unlocks = unlocks;
        _http.Timeout = TimeSpan.FromSeconds(300);
    }

    public async Task<CreatedSpreadsheet> CreateWorkbookAsync(
        string accessToken,
        string fileName,
        string firstSheetName,
        JobWorkbookKind kind,
        string parentFolderId,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(parentFolderId))
        {
            throw new GoogleOAuthException("Google Drive folder is missing.");
        }

        var columns = ColumnsFor(kind);
        var createdFile = await SendJson<DriveFileCreated>(
            accessToken,
            HttpMethod.Post,
            "https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true",
            new
            {
                name = fileName,
                mimeType = "application/vnd.google-apps.spreadsheet",
                parents = new[] { parentFolderId }
            },
            cancellationToken);

        if (string.IsNullOrWhiteSpace(createdFile.Id))
        {
            throw new GoogleOAuthException("Google Drive did not return a spreadsheet.");
        }

        var spreadsheet = await SendJson<SpreadsheetCreated>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{createdFile.Id}?fields=spreadsheetId,spreadsheetUrl,sheets.properties(sheetId,title)",
            null,
            cancellationToken);

        var sheetId = spreadsheet.Sheets?.FirstOrDefault()?.Properties?.SheetId;
        if (string.IsNullOrWhiteSpace(spreadsheet.SpreadsheetId)
            || string.IsNullOrWhiteSpace(spreadsheet.SpreadsheetUrl)
            || sheetId is null)
        {
            throw new GoogleOAuthException("Google Sheets did not return a spreadsheet.");
        }

        var tabId = sheetId.Value;

        var requests = new List<object>
        {
            new
            {
                updateSheetProperties = new
                {
                    properties = new
                    {
                        sheetId = tabId,
                        title = firstSheetName,
                        gridProperties = new
                        {
                            frozenRowCount = 1,
                            rowCount = 200,
                            columnCount = columns.Length
                        }
                    },
                    fields = "title,gridProperties.frozenRowCount,gridProperties.rowCount,gridProperties.columnCount"
                }
            },
            new
            {
                updateCells = new
                {
                    start = new { sheetId = tabId, rowIndex = 0, columnIndex = 0 },
                    rows = new[] { new { values = columns.Select(HeaderCell).ToArray() } },
                    fields = "userEnteredValue"
                }
            }
        };
        requests.AddRange(FormatRequests(tabId, columns));

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{createdFile.Id}:batchUpdate",
            new { requests },
            cancellationToken);

        return new CreatedSpreadsheet(spreadsheet.SpreadsheetId, spreadsheet.SpreadsheetUrl);
    }

    public Task RenameFileAsync(
        string accessToken,
        string spreadsheetId,
        string fileName,
        CancellationToken cancellationToken)
    {
        return SendJson<object>(
            accessToken,
            HttpMethod.Patch,
            $"https://www.googleapis.com/drive/v3/files/{spreadsheetId}",
            new { name = fileName },
            cancellationToken);
    }

    public Task RenameSheetAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        string name,
        CancellationToken cancellationToken)
    {
        return SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new
            {
                requests = new[]
                {
                    new
                    {
                        updateSheetProperties = new
                        {
                            properties = new { sheetId, title = name },
                            fields = "title"
                        }
                    }
                }
            },
            cancellationToken);
    }

    public Task<SpreadsheetSheet> AddSourceLocationSheetAsync(
        string accessToken,
        string spreadsheetId,
        string name,
        CancellationToken cancellationToken)
    {
        return AddFormattedSheetAsync(accessToken, spreadsheetId, name, JobWorkbookKind.Source, null, cancellationToken);
    }

    public async Task<SpreadsheetSheet> ReplaceProfileMainSheetAsync(
        string accessToken,
        string spreadsheetId,
        int currentMainSheetId,
        string archiveTabName,
        string newMainTabName,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var newSheetId = Random.Shared.Next(1, int.MaxValue);
        var requests = new List<object>
        {
            new
            {
                updateSheetProperties = new
                {
                    properties = new { sheetId = currentMainSheetId, title = archiveTabName },
                    fields = "title"
                }
            }
        };
        requests.AddRange(AddSheetRequests(newSheetId, newMainTabName, columns, 0));

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);

        return new SpreadsheetSheet(newSheetId, newMainTabName);
    }

    public Task DeleteSheetAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        CancellationToken cancellationToken)
    {
        return SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = new[] { new { deleteSheet = new { sheetId } } } },
            cancellationToken);
    }

    public async Task<IReadOnlyList<SpreadsheetSheet>> ListSheetsAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,title)",
            null,
            cancellationToken);

        return (payload.Sheets ?? [])
            .Select(sheet => sheet.Properties)
            .Where(properties => properties is not null)
            .Select(properties => new SpreadsheetSheet(properties!.SheetId, properties.Title ?? string.Empty))
            .ToArray();
    }

    public async Task DeleteFileAsync(string accessToken, string spreadsheetId, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(
            HttpMethod.Delete,
            $"https://www.googleapis.com/drive/v3/files/{spreadsheetId}");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var response = await _http.SendAsync(request, cancellationToken);
        if (response.StatusCode is System.Net.HttpStatusCode.NotFound or System.Net.HttpStatusCode.NoContent or System.Net.HttpStatusCode.OK)
        {
            return;
        }

        if (!response.IsSuccessStatusCode)
        {
            var payload = await response.Content.ReadAsStringAsync(cancellationToken);
            throw new GoogleOAuthException(ReadGoogleError(payload, "Google Drive delete failed."));
        }
    }

    public async Task SetFixedRowHeightAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,title,gridProperties.rowCount)",
            null,
            cancellationToken);

        var requests = new List<object>();
        foreach (var sheet in payload.Sheets ?? [])
        {
            if (sheet.Properties is null || JobSheetNames.IsProfileInfoTab(sheet.Properties.Title))
            {
                continue;
            }

            var sheetId = sheet.Properties.SheetId;
            var rowCount = sheet.Properties.GridProperties?.RowCount ?? 200;
            if (rowCount < 1)
            {
                rowCount = 1;
            }

            requests.Add(new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "ROWS", startIndex = 0, endIndex = rowCount },
                    properties = new { pixelSize = 21 },
                    fields = "pixelSize"
                }
            });
            requests.Add(new
            {
                repeatCell = new
                {
                    range = new { sheetId, startRowIndex = 0, endRowIndex = 1 },
                    cell = new { userEnteredFormat = new { wrapStrategy = "WRAP" } },
                    fields = "userEnteredFormat.wrapStrategy"
                }
            });
            if (rowCount > 1)
            {
                requests.Add(BodyCellFormatRequest(sheetId, 1, rowCount));
            }
        }

        if (requests.Count == 0)
        {
            return;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    public async Task RemoveStatusColumnAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var sheets = await ListSheetsAsync(accessToken, spreadsheetId, cancellationToken);
        var requests = new List<object>();
        foreach (var sheet in sheets)
        {
            var payload = await SendJson<SheetValues>(
                accessToken,
                HttpMethod.Get,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheet.Name, "1:1")}",
                null,
                cancellationToken);
            var headers = payload.Values?.FirstOrDefault() ?? [];
            for (var index = headers.Count - 1; index >= 0; index--)
            {
                if (!string.Equals(Cell(headers, index), "Status", StringComparison.Ordinal))
                {
                    continue;
                }

                requests.Add(new
                {
                    deleteDimension = new
                    {
                        range = new
                        {
                            sheetId = sheet.SheetId,
                            dimension = "COLUMNS",
                            startIndex = index,
                            endIndex = index + 1
                        }
                    }
                });
            }
        }

        if (requests.Count == 0)
        {
            return;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    public async Task ProtectWorkbookAsync(
        string accessToken,
        string spreadsheetId,
        string ownerEmail,
        JobWorkbookKind kind,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(ownerEmail))
        {
            return;
        }

        for (var attempt = 0; attempt < 3; attempt++)
        {
            try
            {
                await ApplyWorkbookProtectionAsync(accessToken, spreadsheetId, ownerEmail, kind, cancellationToken);
                return;
            }
            catch (GoogleOAuthException exception)
                when (attempt < 2 && IsStaleProtectedRangeError(exception.Message))
            {
            }
        }
    }

    /// <summary>Hours after its Added time during which a profile row's Status stays editable.</summary>
    private static readonly TimeSpan StatusEditableWindow = ProfileStatusLockRules.EditableWindow;

    private readonly record struct UnprotectedSpan(int StartRow, int EndRow, int StartColumn, int EndColumn)
    {
        public static UnprotectedSpan From(GridRangeInfo range) => new(
            range.StartRowIndex ?? 0,
            range.EndRowIndex ?? int.MaxValue,
            range.StartColumnIndex ?? 0,
            range.EndColumnIndex ?? int.MaxValue);

        public object ToRequest(int sheetId) => new
        {
            sheetId,
            startRowIndex = StartRow == 0 ? (int?)null : StartRow,
            endRowIndex = EndRow == int.MaxValue ? (int?)null : EndRow,
            startColumnIndex = StartColumn,
            endColumnIndex = EndColumn
        };
    }

    /// <summary>
    /// Puts the "Flexis owner lock" on every tab: only the owner edits, except the invited-edit cells.
    /// Profile main tabs: Issue is editable on every row; Status only on rows whose Added time is less than
    /// 24 hours old. Tabs whose lock already matches are left untouched, so calling this often is cheap.
    /// </summary>
    private async Task ApplyWorkbookProtectionAsync(
        string accessToken,
        string spreadsheetId,
        string ownerEmail,
        JobWorkbookKind kind,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets(properties(sheetId,title,gridProperties(columnCount)),protectedRanges(protectedRangeId,description,unprotectedRanges))",
            null,
            cancellationToken);
        var sheets = (payload.Sheets ?? []).Where(sheet => sheet.Properties is not null).ToArray();

        var recentRows = new Dictionary<string, IReadOnlySet<int>>(StringComparer.Ordinal);
        var allStatusTabs = new HashSet<string>(StringComparer.Ordinal);
        if (kind == JobWorkbookKind.Profile)
        {
            // A tab without column H (made before the Added column) has no Added times: all its Status cells lock.
            var mainTabs = sheets
                .Where(sheet => sheet.Properties!.Title is { } title
                    && IsProfileMainTab(title)
                    && (sheet.Properties.GridProperties?.ColumnCount ?? 0) > ProfileAddedColumnIndex)
                .Select(sheet => sheet.Properties!.Title!)
                .ToArray();
            var zone = ResolveTimeZone(payload.Properties?.TimeZone);
            var cutoff = DateTimeOffset.UtcNow - StatusEditableWindow;
            var unlocks = _unlocks is null
                ? []
                : await _unlocks.ActiveForSpreadsheetAsync(spreadsheetId, cancellationToken);
            foreach (var (title, added) in await ReadAddedColumnsAsync(
                accessToken, spreadsheetId, mainTabs, ProfileAddedColumnIndex, zone, cancellationToken))
            {
                var editable = added.Where(item => item.Value >= cutoff).Select(item => item.Key).ToHashSet();
                // Temporary unlocks (Automation → Status unlock) add rows on top of the 24-hour window.
                foreach (var rule in unlocks.Where(rule => rule.Scope == ProfileStatusUnlockScope.AddedBetween))
                {
                    editable.UnionWith(added
                        .Where(item => (rule.AddedFrom is null || item.Value >= rule.AddedFrom)
                            && (rule.AddedTo is null || item.Value <= rule.AddedTo))
                        .Select(item => item.Key));
                }

                recentRows[title] = editable;
            }

            if (unlocks.Any(rule => rule.Scope == ProfileStatusUnlockScope.AllRows))
            {
                allStatusTabs.UnionWith(sheets
                    .Select(sheet => sheet.Properties!.Title)
                    .OfType<string>()
                    .Where(IsProfileMainTab));
            }

            var rowKeys = unlocks
                .Where(rule => rule.Scope == ProfileStatusUnlockScope.Rows)
                .SelectMany(rule => rule.RowKeys)
                .ToHashSet(StringComparer.Ordinal);
            if (rowKeys.Count > 0)
            {
                foreach (var title in mainTabs.Where(title => !allStatusTabs.Contains(title)))
                {
                    // Rows are remembered by job, so the unlock follows a job when rows move.
                    var listingRows = await ReadProfileListingRowsAsync(
                        accessToken, spreadsheetId, title, cancellationToken);
                    var matched = listingRows
                        .Where(row => !row.Listing.IsEmpty
                            && rowKeys.Contains(StatusUnlockKeys.For(row.Listing)))
                        .Select(row => row.RowNumber);
                    var editable = recentRows.TryGetValue(title, out var existingRows)
                        ? existingRows.ToHashSet()
                        : [];
                    editable.UnionWith(matched);
                    recentRows[title] = editable;
                }
            }
        }

        var deleteRequests = new List<object>();
        var addRequests = new List<object>();
        foreach (var sheet in sheets)
        {
            var sheetId = sheet.Properties!.SheetId;
            var title = sheet.Properties.Title;
            var desired = InvitedUnprotectedSpans(
                kind,
                title,
                title is not null && recentRows.TryGetValue(title, out var rows) ? rows : null,
                title is not null && allStatusTabs.Contains(title));
            var existing = (sheet.ProtectedRanges ?? [])
                .Where(range => string.Equals(range.Description, FlexisLockDescription, StringComparison.Ordinal))
                .ToArray();
            if (existing.Length == 1
                && (existing[0].UnprotectedRanges ?? []).Select(UnprotectedSpan.From).ToHashSet().SetEquals(desired))
            {
                continue;
            }

            foreach (var range in existing)
            {
                deleteRequests.Add(new { deleteProtectedRange = new { protectedRangeId = range.ProtectedRangeId } });
            }

            addRequests.Add(new
            {
                addProtectedRange = new
                {
                    protectedRange = new
                    {
                        range = new { sheetId },
                        description = FlexisLockDescription,
                        warningOnly = false,
                        unprotectedRanges = desired.Count == 0
                            ? null
                            : desired.Select(span => span.ToRequest(sheetId)).ToArray(),
                        editors = new
                        {
                            users = new[] { ownerEmail },
                            domainUsersCanEdit = false
                        }
                    }
                }
            });
        }

        if (deleteRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = deleteRequests },
                cancellationToken);
        }

        if (addRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = addRequests },
                cancellationToken);
        }
    }

    private static bool IsProfileMainTab(string title) =>
        !JobSheetNames.IsArchiveTab(title) && !JobSheetNames.IsProfileInfoTab(title);

    private static HashSet<UnprotectedSpan> InvitedUnprotectedSpans(
        JobWorkbookKind kind,
        string? sheetTitle,
        IReadOnlySet<int>? recentRowNumbers,
        bool allStatusRows = false)
    {
        var spans = new HashSet<UnprotectedSpan>();
        var columns = ColumnsFor(kind);
        foreach (var columnIndex in InvitedEditColumnIndexes(kind, sheetTitle))
        {
            var isProfileMainStatus = kind == JobWorkbookKind.Profile
                && sheetTitle is not null
                && IsProfileMainTab(sheetTitle)
                && columns[columnIndex].Name == "Status";
            if (!isProfileMainStatus)
            {
                spans.Add(new UnprotectedSpan(0, int.MaxValue, columnIndex, columnIndex + 1));
                continue;
            }

            if (allStatusRows)
            {
                // Every row below the header.
                spans.Add(new UnprotectedSpan(1, int.MaxValue, columnIndex, columnIndex + 1));
                continue;
            }

            foreach (var (start, end) in ContiguousRowSpans((recentRowNumbers ?? new HashSet<int>()).ToArray()))
            {
                spans.Add(new UnprotectedSpan(start, end, columnIndex, columnIndex + 1));
            }
        }

        return spans;
    }

    /// <summary>Reads one Added column on several tabs, as UTC times keyed by sheet row number.</summary>
    private async Task<Dictionary<string, Dictionary<int, DateTimeOffset>>> ReadAddedColumnsAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyList<string> sheetNames,
        int columnIndex,
        TimeZoneInfo zone,
        CancellationToken cancellationToken)
    {
        var result = new Dictionary<string, Dictionary<int, DateTimeOffset>>(StringComparer.Ordinal);
        if (sheetNames.Count == 0)
        {
            return result;
        }

        var letter = ColumnLetter(columnIndex);
        var query = string.Join("&", sheetNames.Select(name =>
            $"ranges={Uri.EscapeDataString(SheetRange(name, $"{letter}2:{letter}"))}"));
        var batch = await SendJson<BatchSheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchGet?{query}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER",
            null,
            cancellationToken);
        var ranges = batch.ValueRanges ?? [];
        for (var index = 0; index < sheetNames.Count; index++)
        {
            var times = new Dictionary<int, DateTimeOffset>();
            var values = index < ranges.Count ? ranges[index].Values ?? [] : [];
            for (var row = 0; row < values.Count; row++)
            {
                if (values[row].Count > 0 && SerialToUtc(values[row][0], zone) is { } at)
                {
                    times[row + 2] = at;
                }
            }

            result[sheetNames[index]] = times;
        }

        return result;
    }

    private static readonly DateTime SheetsEpoch = new(1899, 12, 30);

    private static DateTimeOffset? SerialToUtc(JsonElement cell, TimeZoneInfo zone)
    {
        double serial;
        if (cell.ValueKind == JsonValueKind.Number)
        {
            serial = cell.GetDouble();
        }
        else if (cell.ValueKind == JsonValueKind.String
            && DateTime.TryParse(
                cell.GetString(),
                System.Globalization.CultureInfo.InvariantCulture,
                System.Globalization.DateTimeStyles.None,
                out var parsed))
        {
            serial = (parsed - SheetsEpoch).TotalDays;
        }
        else
        {
            return null;
        }

        if (serial < 1 || serial > 2_958_465)
        {
            return null;
        }

        try
        {
            var local = DateTime.SpecifyKind(SheetsEpoch.AddDays(serial), DateTimeKind.Unspecified);
            return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, zone), TimeSpan.Zero);
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private static double UtcToSerial(DateTimeOffset at, TimeZoneInfo zone) =>
        (TimeZoneInfo.ConvertTime(at, zone).DateTime - SheetsEpoch).TotalDays;

    public async Task<IReadOnlyDictionary<int, DateTimeOffset>> ReadAddedTimesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        JobWorkbookKind kind,
        CancellationToken cancellationToken)
    {
        var column = kind == JobWorkbookKind.Profile ? ProfileAddedColumnIndex : SourceAddedColumnIndex;
        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets.properties(title,gridProperties(columnCount))",
            null,
            cancellationToken);
        var tab = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal));
        if ((tab?.Properties?.GridProperties?.ColumnCount ?? 0) <= column)
        {
            return new Dictionary<int, DateTimeOffset>();
        }

        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var all = await ReadAddedColumnsAsync(accessToken, spreadsheetId, [sheetName], column, zone, cancellationToken);
        return all.TryGetValue(sheetName, out var times) ? times : new Dictionary<int, DateTimeOffset>();
    }

    public async Task<IReadOnlyDictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>> ReadProfileAddedByTabAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyList<string> sheetNames,
        CancellationToken cancellationToken)
    {
        var result = new Dictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>(StringComparer.Ordinal);
        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets.properties(title)",
            null,
            cancellationToken);
        var existing = (meta.Sheets ?? [])
            .Select(item => item.Properties?.Title)
            .OfType<string>()
            .ToHashSet(StringComparer.Ordinal);
        var tabs = sheetNames.Distinct(StringComparer.Ordinal).Where(existing.Contains).ToArray();
        if (tabs.Length == 0)
        {
            return result;
        }

        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var headerQuery = string.Join("&", tabs.Select(name => $"ranges={Uri.EscapeDataString(SheetRange(name, "1:1"))}"));
        var headers = await SendJson<BatchSheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchGet?{headerQuery}",
            null,
            cancellationToken);
        var headerRanges = headers.ValueRanges ?? [];
        var byColumn = new Dictionary<int, List<string>>();
        for (var index = 0; index < tabs.Length; index++)
        {
            var header = index < headerRanges.Count && headerRanges[index].Values is { Count: > 0 } rows ? rows[0] : [];
            var column = header.FindIndex(cell =>
                string.Equals(Cell([cell], 0).Trim(), ProfileAddedColumnName, StringComparison.OrdinalIgnoreCase));
            if (column < 0)
            {
                result[tabs[index]] = new Dictionary<int, DateTimeOffset>();
                continue;
            }

            if (!byColumn.TryGetValue(column, out var list))
            {
                byColumn[column] = list = [];
            }

            list.Add(tabs[index]);
        }

        foreach (var (column, names) in byColumn)
        {
            foreach (var (name, times) in await ReadAddedColumnsAsync(accessToken, spreadsheetId, names, column, zone, cancellationToken))
            {
                result[name] = times;
            }
        }

        return result;
    }

    public async Task WriteProfileAddedTimesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyDictionary<int, DateTimeOffset> addedByRow,
        CancellationToken cancellationToken)
    {
        if (addedByRow.Count == 0)
        {
            return;
        }

        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets.properties(sheetId,title)",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal))
            ?? throw new ValidationFailedException("Profile sheet was not found.");
        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var requests = addedByRow
            .Select(item => AddedCellRequest(sheet.Properties!.SheetId, item.Key, UtcToSerial(item.Value, zone)))
            .ToArray();
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    private static object AddedCellRequest(int sheetId, int rowNumber, double serial)
    {
        return new
        {
            updateCells = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = rowNumber - 1,
                    endRowIndex = rowNumber,
                    startColumnIndex = ProfileAddedColumnIndex,
                    endColumnIndex = ProfileAddedColumnIndex + 1
                },
                rows = new[]
                {
                    new
                    {
                        values = new[]
                        {
                            new
                            {
                                userEnteredValue = new { numberValue = serial },
                                userEnteredFormat = new
                                {
                                    numberFormat = new { type = "DATE_TIME", pattern = SourceAddedNumberFormat }
                                }
                            }
                        }
                    }
                },
                fields = "userEnteredValue,userEnteredFormat.numberFormat"
            }
        };
    }

    /// <summary>
    /// Tabs made before the Salary range column have Download right after JD. Insert a column there (Google shifts
    /// the data, the table, protections, dropdowns and formatting with it), name it, and fill it from each row's JD.
    /// </summary>
    private async Task EnsureProfileSalaryColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken)
    {
        var headerValues = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, "A1:Z1")}",
            null,
            cancellationToken);
        var header = headerValues.Values is { Count: > 0 } headerRows ? headerRows[0] : [];
        var names = header.Select((_, index) => Cell(header, index).Trim()).ToArray();
        int Find(string name) => Array.FindIndex(names, value => string.Equals(value, name, StringComparison.OrdinalIgnoreCase));
        if (names.All(value => value.Length == 0) || Find(ProfileSalaryColumnName) >= 0)
        {
            return;
        }

        var jdIndex = Find("JD");
        if (jdIndex != ProfileSalaryColumnIndex - 1 || Find("Download") != ProfileSalaryColumnIndex)
        {
            throw new ValidationFailedException(
                $"{mainSheetName} doesn't have JD in column {ColumnLetter(ProfileSalaryColumnIndex - 1)} followed by Download, so Flexis can't add the Salary range column safely. Put the columns back in order and try again.");
        }

        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, mainSheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            throw new ValidationFailedException("Profile sheet was not found.");
        }

        var sheetId = sheet.Properties.SheetId;
        var rowCount = Math.Max(sheet.Properties.GridProperties?.RowCount ?? 200, 2);
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new
            {
                requests = new object[]
                {
                    new
                    {
                        insertDimension = new
                        {
                            range = new
                            {
                                sheetId,
                                dimension = "COLUMNS",
                                startIndex = ProfileSalaryColumnIndex,
                                endIndex = ProfileSalaryColumnIndex + 1
                            },
                            inheritFromBefore = true
                        }
                    }
                }
            },
            cancellationToken);

        // The table grew by one column; give every column its proper name (and Status its dropdown) again.
        var after = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId),tables(tableId,range))",
            null,
            cancellationToken);
        var tab = (after.Sheets ?? []).FirstOrDefault(item => item.Properties?.SheetId == sheetId);
        var table = (tab?.Tables ?? [])
            .FirstOrDefault(item => string.Equals(item.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
            ?? (tab?.Tables ?? []).FirstOrDefault(item => item.Range?.SheetId == sheetId);
        var requests = new List<object>();
        if (table?.TableId is { } tableId && table.Range is { } range)
        {
            var width = Math.Min((range.EndColumnIndex ?? 0) - (range.StartColumnIndex ?? 0), columns.Length);
            if (width > ProfileSalaryColumnIndex)
            {
                requests.Add(new
                {
                    updateTable = new
                    {
                        table = new
                        {
                            tableId,
                            columnProperties = ListingsTableColumnProperties(columns.Take(width).ToArray())
                        },
                        fields = "columnProperties"
                    }
                });
            }
        }

        requests.Add(new
        {
            updateDimensionProperties = new
            {
                range = new
                {
                    sheetId,
                    dimension = "COLUMNS",
                    startIndex = ProfileSalaryColumnIndex,
                    endIndex = ProfileSalaryColumnIndex + 1
                },
                properties = new { pixelSize = columns[ProfileSalaryColumnIndex].Width },
                fields = "pixelSize"
            }
        });
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);

        // Fill the new column from each existing row's JD (jobright JDs start with a "Salary: …" line).
        var salaryLetter = ColumnLetter(ProfileSalaryColumnIndex);
        var jds = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{ColumnLetter(jdIndex)}2:{ColumnLetter(jdIndex)}{rowCount}")}",
            null,
            cancellationToken);
        var jdRows = jds.Values ?? [];
        var data = new List<object>
        {
            new { range = SheetRange(mainSheetName, $"{salaryLetter}1"), values = new[] { new[] { ProfileSalaryColumnName } } }
        };
        if (jdRows.Count > 0)
        {
            data.Add(new
            {
                range = SheetRange(mainSheetName, $"{salaryLetter}2:{salaryLetter}{jdRows.Count + 1}"),
                values = jdRows.Select(row => new[] { JobSalary.FromJd(Cell(row, 0)) }).ToArray()
            });
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchUpdate",
            new { valueInputOption = "RAW", data },
            cancellationToken);
    }

    public async Task EnsureProfileAddedColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken)
    {
        await EnsureProfileAddedColumnCoreAsync(accessToken, spreadsheetId, mainSheetName, cancellationToken);
        await EnsureProfileTrailingColumnAsync(
            accessToken, spreadsheetId, mainSheetName, ProfileSinceAddedColumnName, ProfileAddedColumnName, cancellationToken,
            legacyNames: ProfileSinceAddedLegacyColumnNames);
        await EnsureProfileTrailingColumnAsync(
            accessToken, spreadsheetId, mainSheetName, ProfileIdColumnName, ProfileSinceAddedColumnName, cancellationToken);
    }

    /// <summary>
    /// Adds a Flexis-written column (for example "Since added" after Added, or "ID" after that) on a main
    /// tab that doesn't have it. Refuses when that column already holds something else, or when the column before it
    /// isn't <paramref name="previousName"/>. No-op when present. A column still headed one of <paramref name="legacyNames"/>
    /// is renamed in place and its old values are cleared (the next sync fills it).
    /// </summary>
    private async Task EnsureProfileTrailingColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        string columnName,
        string previousName,
        CancellationToken cancellationToken,
        IReadOnlyList<string>? legacyNames = null)
    {
        var index = ProfileColumnIndex(columnName);
        var previousIndex = ProfileColumnIndex(previousName);
        var letter = ColumnLetter(index);
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),tables(tableId,range))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, mainSheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            throw new ValidationFailedException("Profile sheet was not found.");
        }

        var sheetId = sheet.Properties.SheetId;
        var rowCount = Math.Max(sheet.Properties.GridProperties?.RowCount ?? 200, 2);
        if ((sheet.Properties.GridProperties?.ColumnCount ?? 0) < columns.Length)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = new[] { ExpandSheetGridRequest(sheetId, rowCount, columns.Length) } },
                cancellationToken);
        }

        var header = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, "A1:" + letter + "1")}",
            null,
            cancellationToken);
        var names = header.Values is { Count: > 0 } rows ? rows[0] : [];
        var current = Cell(names, index).Trim();
        if (string.Equals(current, columnName, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        if (legacyNames is not null && legacyNames.Any(name => string.Equals(current, name, StringComparison.OrdinalIgnoreCase)))
        {
            // Same column, new meaning: drop the old values, then rename it through the normal path below
            // (table column, header format, width and header text). The next sync fills the new values.
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{letter}2:{letter}")}:clear",
                new { },
                cancellationToken);
            current = string.Empty;
        }

        // Only on the current layout: the previous column must sit just before it.
        if (!string.Equals(Cell(names, previousIndex).Trim(), previousName, StringComparison.OrdinalIgnoreCase))
        {
            throw new ValidationFailedException(
                $"{mainSheetName} has no {previousName} column at {ColumnLetter(previousIndex)}; the {columnName} column was not added.");
        }

        if (current.Length > 0 && !IsAutoTableColumnName(current))
        {
            throw new ValidationFailedException(
                $"Column {letter} on {mainSheetName} has \"{current}\". Flexis needs it for {columnName}; move it and update again.");
        }

        var requests = new List<object>();
        var table = (sheet.Tables ?? [])
            .FirstOrDefault(item => string.Equals(item.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
            ?? (sheet.Tables ?? []).FirstOrDefault(item => item.Range?.SheetId == sheetId);
        if (table?.TableId is { } tableId)
        {
            requests.Add(new
            {
                updateTable = new
                {
                    table = new
                    {
                        tableId,
                        range = new
                        {
                            sheetId,
                            startRowIndex = table.Range?.StartRowIndex ?? 0,
                            endRowIndex = Math.Max(table.Range?.EndRowIndex ?? 1, 1),
                            startColumnIndex = 0,
                            endColumnIndex = columns.Length
                        },
                        columnProperties = ListingsTableColumnProperties(columns)
                    },
                    fields = "range,columnProperties"
                }
            });
        }

        requests.Add(ListingsHeaderFormatRequest(sheetId, columns.Length));
        requests.Add(new
        {
            updateDimensionProperties = new
            {
                range = new { sheetId, dimension = "COLUMNS", startIndex = index, endIndex = index + 1 },
                properties = new { pixelSize = columns[index].Width },
                fields = "pixelSize"
            }
        });
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{letter}1")}?valueInputOption=RAW",
            new { values = new[] { new[] { columnName } } },
            cancellationToken);
    }

    public Task<int> WriteProfileSinceAddedAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        IReadOnlyDictionary<int, string> valuesByRow,
        CancellationToken cancellationToken) =>
        WriteProfileColumnAsync(accessToken, spreadsheetId, mainSheetName, ProfileSinceAddedColumnName, valuesByRow, cancellationToken);

    public Task<int> WriteProfileListingIdsAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        IReadOnlyDictionary<int, string> valuesByRow,
        CancellationToken cancellationToken) =>
        WriteProfileColumnAsync(accessToken, spreadsheetId, mainSheetName, ProfileIdColumnName, valuesByRow, cancellationToken);

    /// <summary>Writes only the cells of a Flexis-written profile column that differ; rows not listed are cleared.</summary>
    private async Task<int> WriteProfileColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        string columnName,
        IReadOnlyDictionary<int, string> valuesByRow,
        CancellationToken cancellationToken)
    {
        var index = ProfileColumnIndex(columnName);
        var letter = ColumnLetter(index);
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{letter}1:{letter}")}",
            null,
            cancellationToken);
        var values = payload.Values ?? [];
        var current = values.Count > 0 ? Cell(values[0], 0).Trim() : string.Empty;
        if (!string.Equals(current, columnName, StringComparison.OrdinalIgnoreCase))
        {
            return 0; // tab not upgraded yet; the startup upgrade adds the column
        }

        var data = new List<object>();
        var lastRow = Math.Max(values.Count, valuesByRow.Count == 0 ? 0 : valuesByRow.Keys.Max());
        for (var row = 2; row <= lastRow; row++)
        {
            var have = row - 1 < values.Count && values[row - 1].Count > 0 ? Cell(values[row - 1], 0) : string.Empty;
            var want = valuesByRow.TryGetValue(row, out var value) ? value : string.Empty;
            if (!string.Equals(have, want, StringComparison.Ordinal))
            {
                data.Add(new { range = SheetRange(mainSheetName, $"{letter}{row}"), values = new[] { new[] { want } } });
            }
        }

        if (data.Count == 0)
        {
            return 0;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchUpdate",
            new { valueInputOption = "RAW", data },
            cancellationToken);
        return data.Count;
    }

    private async Task EnsureProfileAddedColumnCoreAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken)
    {
        // Salary range first: it moves the old Added column (H) to I, where the check below expects it.
        await EnsureProfileSalaryColumnAsync(accessToken, spreadsheetId, mainSheetName, cancellationToken);
        var letter = ColumnLetter(ProfileAddedColumnIndex);
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),tables(tableId,range))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, mainSheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            throw new ValidationFailedException("Profile sheet was not found.");
        }

        var sheetId = sheet.Properties.SheetId;
        var rowCount = Math.Max(sheet.Properties.GridProperties?.RowCount ?? 200, 2);
        var columnCount = sheet.Properties.GridProperties?.ColumnCount ?? 0;
        if (columnCount < columns.Length)
        {
            // Older profile tabs stop at G. Grow the grid before touching column H at all.
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = new[] { ExpandSheetGridRequest(sheetId, rowCount, columns.Length) } },
                cancellationToken);
            columnCount = columns.Length;
        }

        var header = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{letter}1")}",
            null,
            cancellationToken);
        var current = header.Values is { Count: > 0 } rows ? Cell(rows[0], 0).Trim() : string.Empty;
        if (string.Equals(current, ProfileAddedColumnName, StringComparison.OrdinalIgnoreCase))
        {
            return;
        }

        // When a tab holding a Google Sheets table grows, Google names the new table column "Column 8" by itself.
        // That placeholder is not user data, so it is safe to replace with the Added header.
        if (current.Length > 0 && !IsAutoTableColumnName(current))
        {
            throw new ValidationFailedException(
                $"Column {letter} on {mainSheetName} has \"{current}\". Flexis needs it for the Added time; move it and update again.");
        }

        var requests = new List<object>();
        var table = (sheet.Tables ?? [])
            .FirstOrDefault(item => string.Equals(item.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
            ?? (sheet.Tables ?? []).FirstOrDefault(item => item.Range?.SheetId == sheetId);
        if (table?.TableId is { } tableId)
        {
            requests.Add(new
            {
                updateTable = new
                {
                    table = new
                    {
                        tableId,
                        range = new
                        {
                            sheetId,
                            startRowIndex = table.Range?.StartRowIndex ?? 0,
                            endRowIndex = Math.Max(table.Range?.EndRowIndex ?? 1, 1),
                            startColumnIndex = 0,
                            endColumnIndex = columns.Length
                        },
                        columnProperties = ListingsTableColumnProperties(columns)
                    },
                    fields = "range,columnProperties"
                }
            });
        }

        requests.Add(ListingsHeaderFormatRequest(sheetId, columns.Length));
        requests.Add(new
        {
            updateDimensionProperties = new
            {
                range = new
                {
                    sheetId,
                    dimension = "COLUMNS",
                    startIndex = ProfileAddedColumnIndex,
                    endIndex = ProfileAddedColumnIndex + 1
                },
                properties = new { pixelSize = columns[ProfileAddedColumnIndex].Width },
                fields = "pixelSize"
            }
        });
        requests.Add(new
        {
            repeatCell = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = 1,
                    endRowIndex = rowCount,
                    startColumnIndex = ProfileAddedColumnIndex,
                    endColumnIndex = ProfileAddedColumnIndex + 1
                },
                cell = new
                {
                    userEnteredFormat = new
                    {
                        numberFormat = new { type = "DATE_TIME", pattern = SourceAddedNumberFormat }
                    }
                },
                fields = "userEnteredFormat.numberFormat"
            }
        });
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(mainSheetName, $"{letter}1")}?valueInputOption=RAW",
            new { values = new[] { new[] { ProfileAddedColumnName } } },
            cancellationToken);
    }

    /// <summary>
    /// Refuses to write by column position when the header there isn't the expected one (a tab not yet upgraded
    /// to the current layout, or columns moved by hand), so a value never lands in the wrong column.
    /// </summary>
    private async Task RequireProfileHeaderAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        int columnIndex,
        string expected,
        CancellationToken cancellationToken)
    {
        var letter = ColumnLetter(columnIndex);
        var header = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"{letter}1")}",
            null,
            cancellationToken);
        var current = header.Values is { Count: > 0 } rows ? Cell(rows[0], 0).Trim() : string.Empty;
        if (!string.Equals(current, expected, StringComparison.OrdinalIgnoreCase))
        {
            throw new ValidationFailedException(
                $"Column {letter} on {sheetName} is \"{current}\", not {expected}. Flexis is updating this tab to the new layout; try again in a minute.");
        }
    }

    private static bool IsAutoTableColumnName(string header)
    {
        return System.Text.RegularExpressions.Regex.IsMatch(header, @"^Column\s*\d+$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
    }

    private static IEnumerable<(int StartRowIndex, int EndRowIndex)> ContiguousRowSpans(
        IReadOnlyList<int> sheetRowNumbers)
    {
        var ordered = sheetRowNumbers.Where(row => row > 1).Distinct().OrderBy(row => row).ToArray();
        if (ordered.Length == 0)
        {
            yield break;
        }

        var start = ordered[0];
        var previous = ordered[0];
        for (var index = 1; index < ordered.Length; index++)
        {
            var row = ordered[index];
            if (row == previous + 1)
            {
                previous = row;
                continue;
            }

            yield return (start - 1, previous);
            start = row;
            previous = row;
        }

        yield return (start - 1, previous);
    }

    private static bool IsStaleProtectedRangeError(string message)
    {
        return message.Contains("No protected range with id", StringComparison.OrdinalIgnoreCase);
    }

    private const string SourceAddedColumnName = "Added";
    private const string ProfileAddedColumnName = "Added";
    private const string ProfileSalaryColumnName = "Salary range";

    /// <summary>Applied rows: time from Added to Applied; other rows: time since Added. Written by Flexis.</summary>
    private const string ProfileSinceAddedColumnName = "Since added";

    /// <summary>Earlier headers of the same column (J); existing tabs are renamed by the layout upgrade.</summary>
    private static readonly string[] ProfileSinceAddedLegacyColumnNames = ["Time to lock", "Applied after posting"];

    /// <summary>The job's permanent Flexis ID (FX-00123), given once it has a resume and a link. Written by Flexis.</summary>
    private const string ProfileIdColumnName = "ID";

    private static int ProfileColumnIndex(string name) =>
        Array.FindIndex(ColumnsFor(JobWorkbookKind.Profile), column => column.Name == name);
    private static readonly int ProfileAddedColumnIndex =
        Array.FindIndex(ColumnsFor(JobWorkbookKind.Profile), column => column.Name == ProfileAddedColumnName);
    private static readonly int ProfileSalaryColumnIndex =
        Array.FindIndex(ColumnsFor(JobWorkbookKind.Profile), column => column.Name == ProfileSalaryColumnName);
    private const int SourceAddedColumnIndex = 4;
    private const string SourceAddedNumberFormat = "yyyy-mm-dd hh:mm";

    public async Task<IReadOnlyList<SourceTabStamp>> StampSourceRowsAsync(
        string accessToken,
        string spreadsheetId,
        string? sheetName,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),bandedRanges(bandedRangeId,range),basicFilter(range))",
            null,
            cancellationToken);

        var tabs = (meta.Sheets ?? [])
            .Where(sheet => sheet.Properties?.Title is { } title
                && (sheetName is null || string.Equals(title, sheetName, StringComparison.Ordinal)))
            .ToArray();
        if (tabs.Length == 0)
        {
            return [];
        }

        // Read only A:C (enough to tell a row has data, without pulling every JD) and column E.
        var ranges = new List<string>();
        foreach (var tab in tabs)
        {
            ranges.Add(SheetRange(tab.Properties!.Title!, "A1:C"));
            if ((tab.Properties.GridProperties?.ColumnCount ?? 0) > SourceAddedColumnIndex)
            {
                ranges.Add(SheetRange(tab.Properties.Title!, "E1:E"));
            }
        }

        var query = string.Join("&", ranges.Select(range => $"ranges={Uri.EscapeDataString(range)}"));
        var batch = await SendJson<BatchSheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchGet?{query}",
            null,
            cancellationToken);
        var valueRanges = batch.ValueRanges ?? [];

        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var local = TimeZoneInfo.ConvertTime(now, zone).DateTime;
        var stampText = local.ToString("yyyy-MM-dd HH:mm", System.Globalization.CultureInfo.InvariantCulture);
        var stampSerial = (local - new DateTime(1899, 12, 30)).TotalDays;

        var requests = new List<object>();
        var results = new List<SourceTabStamp>();
        var cursor = 0;
        foreach (var tab in tabs)
        {
            var props = tab.Properties!;
            var sheetId = props.SheetId;
            var rowCount = props.GridProperties?.RowCount ?? 200;
            var columnCount = props.GridProperties?.ColumnCount ?? 0;
            var dataValues = cursor < valueRanges.Count ? valueRanges[cursor].Values ?? [] : [];
            cursor++;
            List<List<JsonElement>> addedValues = [];
            if (columnCount > SourceAddedColumnIndex)
            {
                addedValues = cursor < valueRanges.Count ? valueRanges[cursor].Values ?? [] : [];
                cursor++;
            }

            var header = addedValues.Count > 0 ? Cell(addedValues[0], 0).Trim() : string.Empty;
            var hasColumn = string.Equals(header, SourceAddedColumnName, StringComparison.OrdinalIgnoreCase);
            var dataRows = new List<int>();
            for (var index = 1; index < dataValues.Count; index++)
            {
                var row = dataValues[index];
                if (!string.IsNullOrWhiteSpace(Cell(row, 0))
                    || !string.IsNullOrWhiteSpace(Cell(row, 1))
                    || !string.IsNullOrWhiteSpace(Cell(row, 2)))
                {
                    dataRows.Add(index + 1);
                }
            }

            if (!hasColumn && header.Length > 0 && !IsAutoTableColumnName(header))
            {
                // Column E already holds something the user typed; leave the tab alone.
                results.Add(new SourceTabStamp(sheetId, props.Title!, dataRows.Count, 0, null, false));
                continue;
            }

            if (!hasColumn)
            {
                requests.AddRange(SourceAddedColumnUpgradeRequests(tab, rowCount, columnCount));
            }

            string? lastAdded = null;
            var blankRows = new List<int>();
            foreach (var rowNumber in dataRows)
            {
                var existing = rowNumber - 1 < addedValues.Count && addedValues[rowNumber - 1].Count > 0
                    ? Cell(addedValues[rowNumber - 1], 0).Trim()
                    : string.Empty;
                if (existing.Length == 0)
                {
                    blankRows.Add(rowNumber);
                }
                else if (lastAdded is null || string.CompareOrdinal(existing, lastAdded) > 0)
                {
                    lastAdded = existing;
                }
            }

            foreach (var (startIndex, endRow) in ContiguousRowSpans(blankRows))
            {
                requests.Add(new
                {
                    updateCells = new
                    {
                        range = new
                        {
                            sheetId,
                            startRowIndex = startIndex,
                            endRowIndex = endRow,
                            startColumnIndex = SourceAddedColumnIndex,
                            endColumnIndex = SourceAddedColumnIndex + 1
                        },
                        rows = Enumerable.Range(0, endRow - startIndex).Select(_ => new
                        {
                            values = new[]
                            {
                                new
                                {
                                    userEnteredValue = new { numberValue = stampSerial },
                                    userEnteredFormat = new
                                    {
                                        numberFormat = new { type = "DATE_TIME", pattern = SourceAddedNumberFormat }
                                    }
                                }
                            }
                        }).ToArray(),
                        fields = "userEnteredValue,userEnteredFormat.numberFormat"
                    }
                });
            }

            if (blankRows.Count > 0 && (lastAdded is null || string.CompareOrdinal(stampText, lastAdded) > 0))
            {
                lastAdded = stampText;
            }

            results.Add(new SourceTabStamp(sheetId, props.Title!, dataRows.Count, blankRows.Count, lastAdded, true));
        }

        if (requests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests },
                cancellationToken);
        }

        return results;
    }

    private const int MaxCellTextLength = 45_000;

    public async Task<IReadOnlyList<SourceCompanyRow>> ReadSourceCompaniesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone",
            null,
            cancellationToken);
        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var ranges = $"ranges={Uri.EscapeDataString(SheetRange(sheetName, "A2:A"))}&ranges={Uri.EscapeDataString(SheetRange(sheetName, "E2:E"))}";
        var batch = await SendJson<BatchSheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchGet?{ranges}&valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER",
            null,
            cancellationToken);
        var companies = batch.ValueRanges is { Count: > 0 } ? batch.ValueRanges[0].Values ?? [] : [];
        var added = batch.ValueRanges is { Count: > 1 } ? batch.ValueRanges[1].Values ?? [] : [];

        var rows = new List<SourceCompanyRow>();
        for (var index = 0; index < companies.Count; index++)
        {
            var company = Cell(companies[index], 0).Trim();
            if (company.Length == 0)
            {
                continue;
            }

            DateTimeOffset? addedAt = null;
            if (index < added.Count && added[index].Count > 0
                && added[index][0].ValueKind == JsonValueKind.Number
                && added[index][0].TryGetDouble(out var serial)
                && serial > 0)
            {
                // Sheets date-times are days since 1899-12-30 in the spreadsheet's time zone.
                var local = DateTime.SpecifyKind(new DateTime(1899, 12, 30).AddDays(serial), DateTimeKind.Unspecified);
                addedAt = zone.IsInvalidTime(local)
                    ? new DateTimeOffset(local.AddHours(1) - zone.GetUtcOffset(local.AddHours(1)), TimeSpan.Zero)
                    : new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, zone), TimeSpan.Zero);
            }

            rows.Add(new SourceCompanyRow(index + 2, company, addedAt));
        }

        return rows;
    }

    public async Task<int> AppendSourceRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<JobListingRow> rows,
        DateTimeOffset now,
        CancellationToken cancellationToken)
    {
        if (rows.Count == 0)
        {
            return 0;
        }

        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),bandedRanges(bandedRangeId,range),basicFilter(range))",
            null,
            cancellationToken);
        var tab = (meta.Sheets ?? [])
            .FirstOrDefault(sheet => string.Equals(sheet.Properties?.Title, sheetName, StringComparison.Ordinal))
            ?? throw new ValidationFailedException($"Location tab {sheetName} was not found.");
        var sheetId = tab.Properties!.SheetId;

        // The last row with anything in A:E decides where appending starts; nothing above it is touched.
        var used = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, "A1:E")}",
            null,
            cancellationToken);
        var values = used.Values ?? [];
        var lastFilled = 1;
        for (var index = 0; index < values.Count; index++)
        {
            if (values[index].Any(cell => !string.IsNullOrWhiteSpace(cell.ValueKind == JsonValueKind.String ? cell.GetString() : cell.ToString())))
            {
                lastFilled = index + 1;
            }
        }

        var startRow = lastFilled + 1;
        var endRow = startRow + rows.Count - 1;
        var width = SourceAddedColumnIndex + 1;
        var rowCount = tab.Properties.GridProperties?.RowCount ?? 0;
        var columnCount = tab.Properties.GridProperties?.ColumnCount ?? 0;
        var targetRows = GrowGridSize(rowCount, endRow);
        var targetColumns = Math.Max(columnCount, width);

        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var local = TimeZoneInfo.ConvertTime(now, zone).DateTime;
        var serial = (local - new DateTime(1899, 12, 30)).TotalDays;

        static object Text(string? value)
        {
            var text = value ?? string.Empty;
            if (text.Length > MaxCellTextLength)
            {
                text = text[..MaxCellTextLength] + "…";
            }

            return new { userEnteredValue = new { stringValue = text } };
        }

        var requests = new List<object>();
        if (targetRows > rowCount || targetColumns > columnCount)
        {
            requests.Add(ExpandSheetGridRequest(sheetId, targetRows, targetColumns));
        }

        requests.Add(new
        {
            updateCells = new
            {
                start = new { sheetId, rowIndex = startRow - 1, columnIndex = 0 },
                rows = rows.Select(row => new
                {
                    values = new object[]
                    {
                        Text(row.CompanyName),
                        Text(row.Position),
                        Text(row.Link),
                        Text(row.Jd),
                        new
                        {
                            userEnteredValue = new { numberValue = serial },
                            userEnteredFormat = new
                            {
                                numberFormat = new { type = "DATE_TIME", pattern = SourceAddedNumberFormat }
                            }
                        }
                    }
                }).ToArray(),
                fields = "userEnteredValue,userEnteredFormat.numberFormat"
            }
        });

        // Keep banding and the filter covering the new rows so sorting and colors still work.
        foreach (var band in tab.BandedRanges ?? [])
        {
            if (band.Range is { } range && (range.EndRowIndex ?? 0) < endRow)
            {
                requests.Add(new
                {
                    updateBanding = new
                    {
                        bandedRange = new
                        {
                            bandedRangeId = band.BandedRangeId,
                            range = new
                            {
                                sheetId,
                                startRowIndex = range.StartRowIndex ?? 0,
                                endRowIndex = targetRows,
                                startColumnIndex = range.StartColumnIndex ?? 0,
                                endColumnIndex = Math.Max(range.EndColumnIndex ?? width, width)
                            }
                        },
                        fields = "range"
                    }
                });
            }
        }

        if (tab.BasicFilter?.Range is { } filter && (filter.EndRowIndex ?? targetRows) < endRow)
        {
            requests.Add(new
            {
                setBasicFilter = new
                {
                    filter = new
                    {
                        range = new
                        {
                            sheetId,
                            startRowIndex = filter.StartRowIndex ?? 0,
                            endRowIndex = targetRows,
                            startColumnIndex = filter.StartColumnIndex ?? 0,
                            endColumnIndex = Math.Max(filter.EndColumnIndex ?? width, width)
                        }
                    }
                }
            });
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
        return startRow;
    }

    private static IEnumerable<object> SourceAddedColumnUpgradeRequests(SheetEnvelope tab, int rowCount, int columnCount)
    {
        var sheetId = tab.Properties!.SheetId;
        var width = SourceAddedColumnIndex + 1;
        if (columnCount < width)
        {
            yield return ExpandSheetGridRequest(sheetId, rowCount, width);
        }

        yield return new
        {
            updateCells = new
            {
                start = new { sheetId, rowIndex = 0, columnIndex = SourceAddedColumnIndex },
                rows = new[] { new { values = new[] { HeaderCell(new Column(SourceAddedColumnName, 170)) } } },
                fields = "userEnteredValue"
            }
        };
        yield return ListingsHeaderFormatRequest(sheetId, width);
        yield return new
        {
            repeatCell = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = 1,
                    endRowIndex = rowCount,
                    startColumnIndex = SourceAddedColumnIndex,
                    endColumnIndex = width
                },
                cell = new
                {
                    userEnteredFormat = new
                    {
                        numberFormat = new { type = "DATE_TIME", pattern = SourceAddedNumberFormat }
                    }
                },
                fields = "userEnteredFormat.numberFormat"
            }
        };
        yield return new
        {
            updateDimensionProperties = new
            {
                range = new { sheetId, dimension = "COLUMNS", startIndex = SourceAddedColumnIndex, endIndex = width },
                properties = new { pixelSize = 170 },
                fields = "pixelSize"
            }
        };

        // Widen the banding and the filter so sorting moves the Added cell with its row.
        foreach (var band in tab.BandedRanges ?? [])
        {
            if (band.Range is { } range && range.EndColumnIndex is int end && end < width)
            {
                yield return new
                {
                    updateBanding = new
                    {
                        bandedRange = new
                        {
                            bandedRangeId = band.BandedRangeId,
                            range = new
                            {
                                sheetId,
                                startRowIndex = range.StartRowIndex ?? 0,
                                endRowIndex = range.EndRowIndex ?? rowCount,
                                startColumnIndex = range.StartColumnIndex ?? 0,
                                endColumnIndex = width
                            }
                        },
                        fields = "range"
                    }
                };
            }
        }

        if (tab.BasicFilter?.Range is { } filterRange && (filterRange.EndColumnIndex ?? width) < width)
        {
            yield return new
            {
                setBasicFilter = new
                {
                    filter = new
                    {
                        range = new
                        {
                            sheetId,
                            startRowIndex = filterRange.StartRowIndex ?? 0,
                            endRowIndex = filterRange.EndRowIndex ?? rowCount,
                            startColumnIndex = filterRange.StartColumnIndex ?? 0,
                            endColumnIndex = width
                        }
                    }
                }
            };
        }
    }

    private static TimeZoneInfo ResolveTimeZone(string? id)
    {
        if (!string.IsNullOrWhiteSpace(id))
        {
            try
            {
                return TimeZoneInfo.FindSystemTimeZoneById(id);
            }
            catch (TimeZoneNotFoundException)
            {
            }
            catch (InvalidTimeZoneException)
            {
            }
        }

        return TimeZoneInfo.Utc;
    }

    public async Task<IReadOnlyList<JobListingRow>> ReadListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var rows = await ReadListingSheetRowsAsync(accessToken, spreadsheetId, sheetName, cancellationToken);
        return rows.Select(row => row.Listing).ToArray();
    }

    public async Task<IReadOnlyList<JobListingSheetRow>> ReadListingSheetRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, "A2:D")}",
            null,
            cancellationToken);

        var rows = new List<JobListingSheetRow>();
        var values = payload.Values ?? [];
        for (var index = 0; index < values.Count; index++)
        {
            var listing = ToListing(values[index]);
            if (listing.IsEmpty)
            {
                continue;
            }

            rows.Add(new JobListingSheetRow(index + 2, listing));
        }

        return rows;
    }

    public async Task<IReadOnlySet<int>> ReadLockedRowNumbersAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyCollection<int> rowNumbers,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title),protectedRanges(description,unprotectedRanges))",
            null,
            cancellationToken);
        var sheet = payload.Sheets?.FirstOrDefault(item =>
            string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal));
        var lockRange = sheet?.ProtectedRanges?.FirstOrDefault(range =>
            string.Equals(range.Description, FlexisLockDescription, StringComparison.Ordinal));
        if (lockRange is null)
        {
            return new HashSet<int>();
        }

        var statusColumn = Array.FindIndex(ColumnsFor(JobWorkbookKind.Profile), column => column.Name == "Status");
        var open = (lockRange.UnprotectedRanges ?? [])
            .Where(range => (range.StartColumnIndex ?? 0) <= statusColumn
                && (range.EndColumnIndex ?? int.MaxValue) > statusColumn)
            .ToArray();
        var locked = new HashSet<int>();
        foreach (var rowNumber in rowNumbers)
        {
            var rowIndex = rowNumber - 1;
            var editable = open.Any(range => (range.StartRowIndex ?? 0) <= rowIndex
                && (range.EndRowIndex ?? int.MaxValue) > rowIndex);
            if (!editable)
            {
                locked.Add(rowNumber);
            }
        }

        return locked;
    }

    public async Task<IReadOnlyList<JobListingSheetRow>> ReadProfileListingRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var endColumn = ColumnLetter(columns.Length - 1);
        await EnsureNamedSheetGridAsync(accessToken, spreadsheetId, sheetName, columns.Length, 0, cancellationToken);
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"A1:{endColumn}")}?valueRenderOption=FORMULA",
            null,
            cancellationToken);

        var (layout, values) = ProfileLayout.Split(payload.Values);
        var rows = new List<JobListingSheetRow>();
        for (var index = 0; index < values.Count; index++)
        {
            var listing = layout.ToListing(values[index]);
            if (listing.IsEmpty)
            {
                continue;
            }

            var link = Cell(values[index], layout.Link);
            var download = Cell(values[index], layout.Download);
            listing = listing with
            {
                Link = ExtractHyperlinkUri(link) ?? link,
                Download = ExtractHyperlinkUri(download) ?? download
            };
            rows.Add(new JobListingSheetRow(index + 2, listing));
        }

        return rows;
    }

    public async Task WriteListingDownloadAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        int rowNumber,
        string url,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var downloadIndex = Array.FindIndex(columns, column => column.Name == "Download");
        if (downloadIndex < 0 || rowNumber < 2)
        {
            throw new ValidationFailedException("The profile sheet has no Download column.");
        }

        var titles = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title))",
            null,
            cancellationToken);
        var title = (titles.Sheets ?? []).FirstOrDefault(item => item.Properties?.SheetId == sheetId)?.Properties?.Title
            ?? throw new ValidationFailedException("Profile sheet was not found.");
        await RequireProfileHeaderAsync(accessToken, spreadsheetId, title, downloadIndex, "Download", cancellationToken);

        var request = new
        {
            updateCells = new
            {
                start = new { sheetId, rowIndex = rowNumber - 1, columnIndex = downloadIndex },
                rows = new[]
                {
                    new
                    {
                        values = new[]
                        {
                            new
                            {
                                userEnteredValue = new { stringValue = url },
                                userEnteredFormat = new
                                {
                                    textFormat = new
                                    {
                                        link = new { uri = url },
                                        underline = true,
                                        foregroundColor = new Color(0.066, 0.333, 0.8)
                                    }
                                }
                            }
                        }
                    }
                },
                fields = "userEnteredValue,userEnteredFormat.textFormat"
            }
        };
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = new[] { request } },
            cancellationToken);
    }

    public async Task<IReadOnlyList<JobListingSheetRow>> CompactListingRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var columnCount = columns.Length;
        var endColumn = ColumnLetter(columnCount - 1);
        await EnsureNamedSheetGridAsync(accessToken, spreadsheetId, sheetName, columnCount, 0, cancellationToken);
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"A1:{endColumn}")}",
            null,
            cancellationToken);

        var (layout, values) = ProfileLayout.Split(payload.Values);
        var linkIndex = layout.Link;
        var downloadIndex = layout.Download;
        var filledCells = new List<string[]>();
        var filledListings = new List<JobListingRow>();
        var blankBetween = false;
        var seenBlank = false;
        foreach (var row in values)
        {
            var listing = layout.ToListing(row);
            if (listing.IsEmpty)
            {
                if (filledListings.Count > 0)
                {
                    seenBlank = true;
                }

                continue;
            }

            if (seenBlank)
            {
                blankBetween = true;
            }

            filledListings.Add(listing);
            filledCells.Add(Enumerable.Range(0, columnCount)
                .Select(index =>
                {
                    var value = Cell(row, index);
                    if (index == linkIndex || index == downloadIndex)
                    {
                        return ToHyperlinkFormulaIfUrl(value);
                    }

                    return value;
                })
                .ToArray());
        }

        if (filledListings.Count == 0)
        {
            return [];
        }

        if (!blankBetween && values.Count == filledListings.Count)
        {
            return filledListings
                .Select((listing, index) => new JobListingSheetRow(index + 2, listing))
                .ToArray();
        }

        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title),tables(tableId,range))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            throw new ValidationFailedException("Profile sheet was not found.");
        }

        var sheetId = sheet.Properties.SheetId;
        var compactEndRow = 1 + filledListings.Count;
        var previousEndRow = 1 + values.Count;

        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"A2:{endColumn}{compactEndRow}")}?valueInputOption=USER_ENTERED",
            new { values = filledCells },
            cancellationToken);

        var requests = new List<object>();
        if (previousEndRow > compactEndRow)
        {
            requests.Add(new
            {
                deleteDimension = new
                {
                    range = new
                    {
                        sheetId,
                        dimension = "ROWS",
                        startIndex = compactEndRow,
                        endIndex = previousEndRow
                    }
                }
            });
        }

        var existingTable = (sheet.Tables ?? [])
            .FirstOrDefault(table => string.Equals(table.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
            ?? (sheet.Tables ?? []).FirstOrDefault(table => table.Range?.SheetId == sheetId);
        if (existingTable?.TableId is { } tableId)
        {
            requests.Add(new
            {
                updateTable = new
                {
                    table = new
                    {
                        tableId,
                        range = new
                        {
                            sheetId,
                            startRowIndex = 0,
                            endRowIndex = compactEndRow,
                            startColumnIndex = 0,
                            endColumnIndex = columnCount
                        }
                    },
                    fields = "range"
                }
            });
        }

        requests.AddRange(ListingsDataRowFormatRequests(sheetId, 1, compactEndRow, columnCount));

        if (requests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests },
                cancellationToken);
        }

        return filledListings
            .Select((listing, index) => new JobListingSheetRow(index + 2, listing))
            .ToArray();
    }

    public async Task SetProfileListingStatusesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<ProfileListingStatusUpdate> updates,
        CancellationToken cancellationToken)
    {
        if (updates.Count == 0)
        {
            return;
        }

        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var statusIndex = Array.FindIndex(columns, column => column.Name == "Status");
        if (statusIndex < 0)
        {
            return;
        }

        await RequireProfileHeaderAsync(accessToken, spreadsheetId, sheetName, statusIndex, "Status", cancellationToken);
        var statusColumn = ColumnLetter(statusIndex);
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values:batchUpdate",
            new
            {
                valueInputOption = "USER_ENTERED",
                data = updates.Select(update => new
                {
                    range = SheetRange(sheetName, $"{statusColumn}{update.RowNumber}"),
                    values = new[] { new[] { update.Status } }
                }).ToArray()
            },
            cancellationToken);
    }

    public async Task<IReadOnlyList<JobListingRow>> ReadProfileListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"A1:{ColumnLetter(ColumnsFor(JobWorkbookKind.Profile).Length - 1)}")}",
            null,
            cancellationToken);

        // Archive tabs keep the layout they were made with, so columns are found by their header names.
        var (layout, values) = ProfileLayout.Split(payload.Values);
        return values.Select(layout.ToListing).ToArray();
    }

    public async Task EnsureProfileStatusDropdownAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,title),sheets.bandedRanges(bandedRangeId,range),sheets.tables(tableId,name,range,columnProperties)",
            null,
            cancellationToken);

        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var statusIndex = Array.FindIndex(columns, column => column.Name == "Status");
        if (statusIndex < 0)
        {
            return;
        }

        var prepRequests = new List<object>();
        var tableRequests = new List<object>();
        var styleRequests = new List<object>();
        foreach (var sheet in payload.Sheets ?? [])
        {
            if (sheet.Properties is null
                || JobSheetNames.IsProfileInfoTab(sheet.Properties.Title)
                || JobSheetNames.IsArchiveTab(sheet.Properties.Title))
            {
                continue;
            }

            var sheetId = sheet.Properties.SheetId;
            var existingTable = (sheet.Tables ?? [])
                .FirstOrDefault(table => string.Equals(table.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
                ?? (sheet.Tables ?? []).FirstOrDefault(table => table.Range?.SheetId == sheetId);
            if (existingTable?.TableId is { } tableId)
            {
                tableRequests.Add(UpdateListingsTableStatusColumnRequest(tableId, statusIndex, columns[statusIndex].Name));
                styleRequests.Add(UpdateListingsTableRowsPropertiesRequest(tableId));
                styleRequests.AddRange(ListingsTableSurfaceFormatRequests(sheetId, columns.Length));
                continue;
            }

            foreach (var banding in sheet.BandedRanges ?? [])
            {
                prepRequests.Add(new { deleteBanding = new { bandedRangeId = banding.BandedRangeId } });
            }

            prepRequests.Add(new { clearBasicFilter = new { sheetId } });
            prepRequests.Add(ClearStatusDataValidationRequest(sheetId, statusIndex));
            tableRequests.Add(AddListingsTableRequest(sheetId, columns));
            styleRequests.AddRange(ListingsTableSurfaceFormatRequests(sheetId, columns.Length));
            styleRequests.AddRange(DeleteConditionalFormatRequests(sheetId, sheet.ConditionalFormats?.Count ?? 0));
            styleRequests.AddRange(StatusConditionalFormatRequests(sheetId, statusIndex));
        }

        if (prepRequests.Count == 0 && tableRequests.Count == 0 && styleRequests.Count == 0)
        {
            return;
        }

        if (prepRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = prepRequests },
                cancellationToken);
        }

        if (tableRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = tableRequests },
                cancellationToken);
        }

        if (styleRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = styleRequests },
                cancellationToken);
        }
    }

    public async Task EnsureProfileMainStatusColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken)
    {
        var payload = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,title),sheets.tables(tableId,range,columnProperties)",
            null,
            cancellationToken);

        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var statusIndex = Array.FindIndex(columns, column => column.Name == "Status");
        if (statusIndex < 0)
        {
            return;
        }

        var requests = new List<object>();
        foreach (var sheet in payload.Sheets ?? [])
        {
            if (sheet.Properties is null
                || !string.Equals(sheet.Properties.Title, mainSheetName, StringComparison.Ordinal))
            {
                continue;
            }

            var sheetId = sheet.Properties.SheetId;
            var existingTable = (sheet.Tables ?? [])
                .FirstOrDefault(table => string.Equals(table.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
                ?? (sheet.Tables ?? []).FirstOrDefault(table => table.Range?.SheetId == sheetId);
            if (existingTable?.TableId is not { } tableId)
            {
                return;
            }

            requests.Add(UpdateListingsTableStatusColumnRequest(tableId, statusIndex, columns[statusIndex].Name));
        }

        if (requests.Count == 0)
        {
            return;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    public async Task AppendListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<JobListingRow> rows,
        CancellationToken cancellationToken)
    {
        if (rows.Count == 0)
        {
            return;
        }

        var existingRows = await ReadListingSheetRowsAsync(
            accessToken,
            spreadsheetId,
            sheetName,
            cancellationToken);
        var lastDataRow = existingRows.Count == 0
            ? 1
            : existingRows.Max(row => row.RowNumber);
        var startRow = lastDataRow + 1;
        var endRow = startRow + rows.Count - 1;

        var meta = await SendJson<SpreadsheetMeta>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=properties.timeZone,sheets(properties(sheetId,title,gridProperties(rowCount,columnCount)),tables(tableId,range))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            throw new ValidationFailedException("Profile sheet was not found.");
        }

        var zone = ResolveTimeZone(meta.Properties?.TimeZone);
        var appendedAt = DateTimeOffset.UtcNow;
        var sheetId = sheet.Properties.SheetId;
        var columnCount = ColumnsFor(JobWorkbookKind.Profile).Length;
        var existingTable = (sheet.Tables ?? [])
            .FirstOrDefault(table => string.Equals(table.TableId, ListingsTableId(sheetId), StringComparison.Ordinal))
            ?? (sheet.Tables ?? []).FirstOrDefault(table => table.Range?.SheetId == sheetId);

        var currentRowCount = sheet.Properties.GridProperties?.RowCount ?? 0;
        var currentColumnCount = sheet.Properties.GridProperties?.ColumnCount ?? 0;
        var targetRowCount = GrowGridSize(currentRowCount, endRow);
        var targetColumnCount = GrowGridSize(currentColumnCount, columnCount, chunk: 1);

        var resizeRequests = new List<object>();
        if (targetRowCount > currentRowCount || targetColumnCount > currentColumnCount)
        {
            resizeRequests.Add(ExpandSheetGridRequest(sheetId, targetRowCount, targetColumnCount));
        }

        if (existingTable?.TableId is { } tableId)
        {
            resizeRequests.Add(new
            {
                updateTable = new
                {
                    table = new
                    {
                        tableId,
                        range = new
                        {
                            sheetId,
                            startRowIndex = 0,
                            endRowIndex = endRow,
                            startColumnIndex = 0,
                            endColumnIndex = columnCount
                        }
                    },
                    fields = "range"
                }
            });
        }

        if (resizeRequests.Count > 0)
        {
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new { requests = resizeRequests },
                cancellationToken);
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"A{startRow}:{ColumnLetter(ProfileSalaryColumnIndex)}{endRow}")}?valueInputOption=USER_ENTERED",
            new
            {
                values = rows.Select(row => new[]
                {
                    row.CompanyName,
                    row.Position,
                    row.Link,
                    row.Jd,
                    row.SalaryRange.Length > 0 ? row.SalaryRange : JobSalary.FromJd(row.Jd)
                }).ToArray()
            },
            cancellationToken);

        var formatRequests = ListingsDataRowFormatRequests(
                sheetId,
                startRow - 1,
                endRow,
                columnCount)
            .Concat(rows.Select((row, offset) =>
                AddedCellRequest(sheetId, startRow + offset, UtcToSerial(row.AddedAt ?? appendedAt, zone))))
            .ToArray();
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = formatRequests },
            cancellationToken);
    }

    public async Task RewriteUrlColumnsAsHyperlinksAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(JobWorkbookKind.Profile);
        var linkIndex = Array.FindIndex(columns, column => column.Name == "Link");
        var downloadIndex = Array.FindIndex(columns, column => column.Name == "Download");
        var urlColumnIndices = new[] { linkIndex, downloadIndex }.Where(index => index >= 0).ToArray();
        if (urlColumnIndices.Length == 0)
        {
            return;
        }

        var firstCol = urlColumnIndices.Min();
        var lastCol = urlColumnIndices.Max();
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets(properties(sheetId,title))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .FirstOrDefault(item => string.Equals(item.Properties?.Title, sheetName, StringComparison.Ordinal));
        if (sheet?.Properties is null)
        {
            return;
        }

        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(sheetName, $"{ColumnLetter(firstCol)}2:{ColumnLetter(lastCol)}")}?valueRenderOption=FORMULA",
            null,
            cancellationToken);

        var requests = new List<object>();
        var rowValues = payload.Values ?? [];
        for (var i = 0; i < rowValues.Count; i++)
        {
            foreach (var colIndex in urlColumnIndices)
            {
                var raw = Cell(rowValues[i], colIndex - firstCol);
                var uri = ExtractHyperlinkUri(raw);
                if (uri is null)
                {
                    continue;
                }

                requests.Add(new
                {
                    updateCells = new
                    {
                        start = new { sheetId = sheet.Properties.SheetId, rowIndex = i + 1, columnIndex = colIndex },
                        rows = new[]
                        {
                            new
                            {
                                values = new[]
                                {
                                    new
                                    {
                                        userEnteredValue = new { stringValue = uri },
                                        userEnteredFormat = new
                                        {
                                            textFormat = new
                                            {
                                                link = new { uri },
                                                underline = true,
                                                foregroundColor = new Color(0.066, 0.333, 0.8)
                                            }
                                        }
                                    }
                                }
                            }
                        },
                        fields = "userEnteredValue,userEnteredFormat.textFormat"
                    }
                });
            }
        }

        if (requests.Count == 0)
        {
            return;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    public async Task EnsureProfileInfoSheetAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var sheets = await ListSheetsAsync(accessToken, spreadsheetId, cancellationToken);
        if (sheets.Any(sheet => JobSheetNames.IsProfileInfoTab(sheet.Name)))
        {
            return;
        }

        var fields = ProfileInfoFields;
        var sheetId = Random.Shared.Next(1, int.MaxValue);
        var rows = new List<object>
        {
            new
            {
                values = new[]
                {
                    HeaderCell(new Column("Field", 220)),
                    HeaderCell(new Column("Value", 360))
                }
            }
        };
        foreach (var field in fields)
        {
            rows.Add(new
            {
                values = new object[]
                {
                    new { userEnteredValue = new { stringValue = field } },
                    new { userEnteredValue = new { stringValue = string.Empty } }
                }
            });
        }

        var requests = new List<object>
        {
            new
            {
                addSheet = new
                {
                    properties = new
                    {
                        sheetId,
                        title = JobSheetNames.ProfileInfoTab,
                        index = 1,
                        gridProperties = new
                        {
                            frozenRowCount = 1,
                            rowCount = Math.Max(fields.Length + 5, 20),
                            columnCount = 2
                        }
                    }
                }
            },
            new
            {
                updateCells = new
                {
                    start = new { sheetId, rowIndex = 0, columnIndex = 0 },
                    rows,
                    fields = "userEnteredValue"
                }
            }
        };
        requests.AddRange(FormatRequests(sheetId, [new Column("Field", 220), new Column("Value", 360)]));
        requests.Add(new
        {
            updateDimensionProperties = new
            {
                range = new
                {
                    sheetId,
                    dimension = "ROWS",
                    startIndex = 0,
                    endIndex = fields.Length + 5
                },
                properties = new { pixelSize = 28 },
                fields = "pixelSize"
            }
        });

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests },
            cancellationToken);
    }

    /// <summary>
    /// Older versions wrote Profile info as typed input, so a value such as "+1 555 123 4567" became a formula
    /// that shows #ERROR!. Read formulas back as the text that was typed.
    /// </summary>
    private static string ProfileInfoText(string value)
    {
        return value.StartsWith("=+", StringComparison.Ordinal) || value.StartsWith("=-", StringComparison.Ordinal)
            ? value[1..]
            : value;
    }

    public async Task<IReadOnlyDictionary<string, string>> ReadProfileInfoAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        await EnsureProfileInfoSheetAsync(accessToken, spreadsheetId, cancellationToken);
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(JobSheetNames.ProfileInfoTab, "A2:B20")}?valueRenderOption=FORMULA",
            null,
            cancellationToken);

        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var field in ProfileInfoFields)
        {
            map[field] = string.Empty;
        }

        foreach (var row in payload.Values ?? [])
        {
            var label = Cell(row, 0).Trim();
            if (label.Length == 0 || !map.ContainsKey(label))
            {
                continue;
            }

            map[label] = ProfileInfoText(Cell(row, 1));
        }

        return map;
    }

    public async Task WriteProfileInfoAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyDictionary<string, string> values,
        CancellationToken cancellationToken)
    {
        await EnsureProfileInfoSheetAsync(accessToken, spreadsheetId, cancellationToken);
        var rows = ProfileInfoFields
            .Select(field => new[]
            {
                field,
                values.TryGetValue(field, out var value) ? value : string.Empty
            })
            .ToArray();

        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(JobSheetNames.ProfileInfoTab, "A2:B11")}?valueInputOption=RAW",
            new { values = rows },
            cancellationToken);
    }

    private const string JobMasterProfileManagementSheet = "Profile Management";

    private static readonly string[] JobMasterProfileManagementHeaders =
    [
        "Name",
        "Tab",
        "Sheet",
        "Prompt",
        "Resume Style",
        "Owner"
    ];

    public async Task<CreatedSpreadsheet> EnsureJobMasterWorkbookAsync(
        string accessToken,
        string rootFolderId,
        string? existingSpreadsheetId,
        CancellationToken cancellationToken)
    {
        string spreadsheetId;
        if (!string.IsNullOrWhiteSpace(existingSpreadsheetId))
        {
            var active = await SendJson<SpreadsheetCreated>(
                accessToken,
                HttpMethod.Get,
                $"https://sheets.googleapis.com/v4/spreadsheets/{existingSpreadsheetId}?fields=spreadsheetId,spreadsheetUrl",
                null,
                cancellationToken);
            if (!string.IsNullOrWhiteSpace(active.SpreadsheetId) && !string.IsNullOrWhiteSpace(active.SpreadsheetUrl))
            {
                spreadsheetId = active.SpreadsheetId;
                await EnsureJobMasterProfileManagementSheetAsync(accessToken, spreadsheetId, cancellationToken);
                return new CreatedSpreadsheet(spreadsheetId, active.SpreadsheetUrl);
            }
        }

        var createdFile = await SendJson<DriveFileCreated>(
            accessToken,
            HttpMethod.Post,
            "https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true",
            new
            {
                name = FlexisDriveLayout.JobMasterFileName,
                mimeType = "application/vnd.google-apps.spreadsheet",
                parents = new[] { rootFolderId }
            },
            cancellationToken);

        if (string.IsNullOrWhiteSpace(createdFile.Id))
        {
            throw new GoogleOAuthException("Google Drive did not return a spreadsheet.");
        }

        spreadsheetId = createdFile.Id;
        var spreadsheet = await SendJson<SpreadsheetCreated>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,sheets.properties(sheetId,title)",
            null,
            cancellationToken);

        if (string.IsNullOrWhiteSpace(spreadsheet.SpreadsheetId) || string.IsNullOrWhiteSpace(spreadsheet.SpreadsheetUrl))
        {
            throw new GoogleOAuthException("Google Sheets did not return a spreadsheet.");
        }

        await EnsureJobMasterProfileManagementSheetAsync(accessToken, spreadsheet.SpreadsheetId, cancellationToken);
        return new CreatedSpreadsheet(spreadsheet.SpreadsheetId, spreadsheet.SpreadsheetUrl);
    }

    public async Task<CreatedSpreadsheet> EnsureSearchBaseWorkbookAsync(
        string accessToken,
        string workspaceFolderId,
        string? existingSpreadsheetId,
        CancellationToken cancellationToken)
    {
        if (!string.IsNullOrWhiteSpace(existingSpreadsheetId))
        {
            try
            {
                var active = await SendJson<SpreadsheetCreated>(
                    accessToken,
                    HttpMethod.Get,
                    $"https://sheets.googleapis.com/v4/spreadsheets/{existingSpreadsheetId}?fields=spreadsheetId,spreadsheetUrl",
                    null,
                    cancellationToken);
                if (!string.IsNullOrWhiteSpace(active.SpreadsheetId) && !string.IsNullOrWhiteSpace(active.SpreadsheetUrl))
                {
                    await EnsureSearchBaseMainSheetAsync(accessToken, active.SpreadsheetId, cancellationToken);
                    return new CreatedSpreadsheet(active.SpreadsheetId, active.SpreadsheetUrl);
                }
            }
            catch (GoogleOAuthException)
            {
            }
        }

        return await CreateWorkbookAsync(
            accessToken,
            FlexisDriveLayout.SearchBaseFileName,
            FlexisDriveLayout.SearchBaseSheetName,
            JobWorkbookKind.SearchBase,
            workspaceFolderId,
            cancellationToken);
    }

    public async Task<IReadOnlyList<SearchBaseListingRow>> ReadSearchBaseListingsAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        await EnsureSearchBaseMainSheetAsync(accessToken, spreadsheetId, cancellationToken);
        var payload = await SendJson<SheetValues>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(FlexisDriveLayout.SearchBaseSheetName, "A2:H")}",
            null,
            cancellationToken);

        return (payload.Values ?? [])
            .Select(ToSearchBaseListing)
            .ToArray();
    }

    private async Task EnsureSearchBaseMainSheetAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var spreadsheet = await SendJson<SpreadsheetCreated>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=spreadsheetId,spreadsheetUrl,sheets.properties(sheetId,title)",
            null,
            cancellationToken);
        var sheets = (spreadsheet.Sheets ?? [])
            .Where(item => item.Properties is not null)
            .Select(item => new SpreadsheetSheet(item.Properties!.SheetId, item.Properties.Title ?? string.Empty))
            .ToList();
        var main = sheets.FirstOrDefault(item =>
            string.Equals(item.Name, FlexisDriveLayout.SearchBaseSheetName, StringComparison.Ordinal));
        if (main is null)
        {
            if (sheets.Count == 1 && string.IsNullOrWhiteSpace(sheets[0].Name))
            {
                await RenameSheetAsync(
                    accessToken,
                    spreadsheetId,
                    sheets[0].SheetId,
                    FlexisDriveLayout.SearchBaseSheetName,
                    cancellationToken);
            }
            else if (sheets.Count == 1)
            {
                await RenameSheetAsync(
                    accessToken,
                    spreadsheetId,
                    sheets[0].SheetId,
                    FlexisDriveLayout.SearchBaseSheetName,
                    cancellationToken);
            }
            else
            {
                await AddFormattedSheetAsync(
                    accessToken,
                    spreadsheetId,
                    FlexisDriveLayout.SearchBaseSheetName,
                    JobWorkbookKind.SearchBase,
                    0,
                    cancellationToken);
            }
        }

        var columns = ColumnsFor(JobWorkbookKind.SearchBase);
        await EnsureNamedSheetGridAsync(accessToken, spreadsheetId, FlexisDriveLayout.SearchBaseSheetName, columns.Length, 0, cancellationToken);
        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(FlexisDriveLayout.SearchBaseSheetName, "A1:H1")}?valueInputOption=USER_ENTERED",
            new { values = new[] { columns.Select(column => column.Name).ToArray() } },
            cancellationToken);
    }

    private static SearchBaseListingRow ToSearchBaseListing(List<JsonElement> row)
    {
        return new SearchBaseListingRow(
            Cell(row, 0),
            Cell(row, 1),
            Cell(row, 2),
            Cell(row, 3),
            Cell(row, 4),
            Cell(row, 5),
            Cell(row, 6),
            Cell(row, 7));
    }

    public async Task SyncJobMasterProfileManagementAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyList<JobMasterProfileRow> rows,
        CancellationToken cancellationToken)
    {
        await EnsureJobMasterProfileManagementSheetAsync(accessToken, spreadsheetId, cancellationToken);
        var values = new List<object[]>(rows.Count + 1)
        {
            JobMasterProfileManagementHeaders
        };
        foreach (var row in rows)
        {
            values.Add(
            [
                row.Name,
                row.Tab,
                row.Sheet,
                row.Prompt,
                row.ResumeStyle?.ToString() ?? string.Empty,
                row.Owner
            ]);
        }

        var endRow = Math.Max(values.Count, 2);
        var sheets = await ListSheetsAsync(accessToken, spreadsheetId, cancellationToken);
        var sheet = sheets.FirstOrDefault(item => string.Equals(item.Name, JobMasterProfileManagementSheet, StringComparison.Ordinal))
            ?? throw new GoogleOAuthException("Profile Management sheet was not found.");
        await EnsureSheetGridCapacityAsync(
            accessToken,
            spreadsheetId,
            sheet.SheetId,
            endRow,
            JobMasterProfileManagementHeaders.Length,
            cancellationToken);
        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(JobMasterProfileManagementSheet, $"A1:F{endRow}")}?valueInputOption=USER_ENTERED",
            new { values },
            cancellationToken);

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new
            {
                requests = JobMasterProfileManagementFormatRequests(sheet.SheetId, endRow)
            },
            cancellationToken);
    }

    private async Task EnsureJobMasterProfileManagementSheetAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var sheets = await ListSheetsAsync(accessToken, spreadsheetId, cancellationToken);
        var profileManagement = sheets.FirstOrDefault(item =>
            string.Equals(item.Name, JobMasterProfileManagementSheet, StringComparison.Ordinal));
        if (profileManagement is null)
        {
            var first = sheets.FirstOrDefault()
                ?? throw new GoogleOAuthException("Google Sheets returned no tabs.");
            await SendJson<object>(
                accessToken,
                HttpMethod.Post,
                $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
                new
                {
                    requests = new object[]
                    {
                        new
                        {
                            updateSheetProperties = new
                            {
                                properties = new
                                {
                                    sheetId = first.SheetId,
                                    title = JobMasterProfileManagementSheet,
                                    gridProperties = new
                                    {
                                        frozenRowCount = 1,
                                        rowCount = 500,
                                        columnCount = JobMasterProfileManagementHeaders.Length
                                    }
                                },
                                fields = "title,gridProperties.frozenRowCount,gridProperties.rowCount,gridProperties.columnCount"
                            }
                        }
                    }
                },
                cancellationToken);
            profileManagement = new SpreadsheetSheet(first.SheetId, JobMasterProfileManagementSheet);
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Put,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}/values/{ValuesRange(JobMasterProfileManagementSheet, "A1:F1")}?valueInputOption=USER_ENTERED",
            new { values = new[] { JobMasterProfileManagementHeaders } },
            cancellationToken);
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new
            {
                requests = JobMasterProfileManagementFormatRequests(profileManagement.SheetId, 500)
            },
            cancellationToken);
    }

    private static object[] JobMasterProfileManagementFormatRequests(int sheetId, int rowCount)
    {
        return
        [
            new
            {
                repeatCell = new
                {
                    range = new
                    {
                        sheetId,
                        startRowIndex = 0,
                        endRowIndex = 1,
                        startColumnIndex = 0,
                        endColumnIndex = JobMasterProfileManagementHeaders.Length
                    },
                    cell = new
                    {
                        userEnteredFormat = new
                        {
                            backgroundColor = new Color(0.055, 0.153, 0.267),
                            horizontalAlignment = "LEFT",
                            verticalAlignment = "MIDDLE",
                            wrapStrategy = "WRAP",
                            textFormat = new
                            {
                                foregroundColor = new Color(0.969, 0.957, 0.937),
                                fontFamily = "Calibri",
                                fontSize = 11,
                                bold = true
                            }
                        }
                    },
                    fields = "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)"
                }
            },
            new
            {
                repeatCell = new
                {
                    range = new
                    {
                        sheetId,
                        startRowIndex = 1,
                        endRowIndex = rowCount,
                        startColumnIndex = 0,
                        endColumnIndex = JobMasterProfileManagementHeaders.Length
                    },
                    cell = new
                    {
                        userEnteredFormat = new
                        {
                            horizontalAlignment = "LEFT",
                            verticalAlignment = "TOP",
                            wrapStrategy = "WRAP",
                            textFormat = new
                            {
                                foregroundColor = new Color(0, 0, 0),
                                fontFamily = "Calibri",
                                fontSize = 11
                            }
                        }
                    },
                    fields = "userEnteredFormat(textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "ROWS", startIndex = 0, endIndex = rowCount },
                    properties = new { pixelSize = 21 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 0, endIndex = 1 },
                    properties = new { pixelSize = 180 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 1, endIndex = 2 },
                    properties = new { pixelSize = 180 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 2, endIndex = 3 },
                    properties = new { pixelSize = 280 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 3, endIndex = 4 },
                    properties = new { pixelSize = 360 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 4, endIndex = 5 },
                    properties = new { pixelSize = 120 },
                    fields = "pixelSize"
                }
            },
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = 5, endIndex = 6 },
                    properties = new { pixelSize = 160 },
                    fields = "pixelSize"
                }
            }
        ];
    }

    private static readonly string[] ProfileInfoFields =
    [
        "Name",
        "Address",
        "Mail",
        "Password",
        "LinkedIn",
        "Phone",
        "Sex",
        "Target Rate (Monthly)",
        "Race",
        "Veteran Status"
    ];

    private static Column[] ColumnsFor(JobWorkbookKind kind)
    {
        return kind switch
        {
            JobWorkbookKind.Profile =>
            [
                new Column("Company Name", 180),
                new Column("Position", 180),
                new Column("Link", 220),
                new Column("JD", 280),
                new Column(ProfileSalaryColumnName, 170),
                new Column("Download", 140),
                new Column("Status", 130),
                new Column("Issue", 200),
                new Column(ProfileAddedColumnName, 150),
                new Column(ProfileSinceAddedColumnName, 170),
                new Column(ProfileIdColumnName, 100)
            ],
            JobWorkbookKind.SearchBase =>
            [
                new Column("Company Name", 180),
                new Column("Position", 180),
                new Column("Link", 220),
                new Column("JD", 280),
                new Column("Download", 140),
                new Column("Status", 130),
                new Column("Issue", 200),
                new Column("Profile", 160)
            ],
            _ =>
            [
                new Column("Company Name", 200),
                new Column("Position", 200),
                new Column("Link", 240),
                new Column("JD", 300),
                new Column(SourceAddedColumnName, 170)
            ]
        };
    }

    private static int[] InvitedEditColumnIndexes(JobWorkbookKind kind, string? sheetTitle)
    {
        if (kind == JobWorkbookKind.Profile
            && (JobSheetNames.IsArchiveTab(sheetTitle) || JobSheetNames.IsProfileInfoTab(sheetTitle)))
        {
            return [];
        }

        var columns = ColumnsFor(kind);
        return columns
            .Select((column, index) => (column.Name, index))
            .Where(column => column.Name is "Status" or "Issue")
            .Select(column => column.index)
            .ToArray();
    }

    private async Task<SpreadsheetSheet> AddFormattedSheetAsync(
        string accessToken,
        string spreadsheetId,
        string name,
        JobWorkbookKind kind,
        int? index,
        CancellationToken cancellationToken)
    {
        var columns = ColumnsFor(kind);
        var sheetId = Random.Shared.Next(1, int.MaxValue);
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = AddSheetRequests(sheetId, name, columns, index) },
            cancellationToken);

        return new SpreadsheetSheet(sheetId, name);
    }

    private static object[] AddSheetRequests(int sheetId, string name, Column[] columns, int? index)
    {
        object properties = index is { } sheetIndex
            ? new
            {
                sheetId,
                title = name,
                index = sheetIndex,
                gridProperties = new
                {
                    frozenRowCount = 1,
                    rowCount = 200,
                    columnCount = columns.Length
                }
            }
            : new
            {
                sheetId,
                title = name,
                gridProperties = new
                {
                    frozenRowCount = 1,
                    rowCount = 200,
                    columnCount = columns.Length
                }
            };

        return new object[]
        {
            new { addSheet = new { properties } },
            new
            {
                updateCells = new
                {
                    start = new { sheetId, rowIndex = 0, columnIndex = 0 },
                    rows = new[] { new { values = columns.Select(HeaderCell).ToArray() } },
                    fields = "userEnteredValue"
                }
            }
        }.Concat(FormatRequests(sheetId, columns)).ToArray();
    }

    private static object HeaderCell(Column column)
    {
        return new { userEnteredValue = new { stringValue = column.Name } };
    }

    private static object BodyCellFormatRequest(
        int sheetId,
        int startRowIndex,
        int endRowIndex,
        int? endColumnIndex = null)
    {
        object range = endColumnIndex is int columnCount
            ? new
            {
                sheetId,
                startRowIndex,
                endRowIndex,
                startColumnIndex = 0,
                endColumnIndex = columnCount
            }
            : new
            {
                sheetId,
                startRowIndex,
                endRowIndex
            };

        return new
        {
            repeatCell = new
            {
                range,
                cell = new
                {
                    userEnteredFormat = new
                    {
                        wrapStrategy = "WRAP",
                        textFormat = new
                        {
                            foregroundColor = new Color(0, 0, 0),
                            fontFamily = "Calibri",
                            fontSize = 11
                        }
                    }
                },
                fields = "userEnteredFormat.wrapStrategy,userEnteredFormat.textFormat.foregroundColor,userEnteredFormat.textFormat.fontFamily,userEnteredFormat.textFormat.fontSize"
            }
        };
    }

    private static bool TryParseAppendedRowRange(string? updatedRange, out int startRow, out int endRow)
    {
        startRow = 0;
        endRow = 0;
        if (string.IsNullOrWhiteSpace(updatedRange))
        {
            return false;
        }

        var separator = updatedRange.LastIndexOf('!');
        if (separator < 0 || separator >= updatedRange.Length - 1)
        {
            return false;
        }

        var cells = updatedRange[(separator + 1)..].Split(':');
        if (cells.Length != 2)
        {
            return false;
        }

        return TryParseSheetRow(cells[0], out startRow) && TryParseSheetRow(cells[1], out endRow);
    }

    private static bool TryParseSheetRow(string cellReference, out int row)
    {
        row = 0;
        var digits = new string(cellReference.Where(char.IsDigit).ToArray());
        return int.TryParse(digits, out row) && row > 0;
    }

    private static string ListingsTableId(int sheetId) => $"flexis-listings-{sheetId}";

    private static string ListingsTableName(int sheetId) => $"Flexis Listings {sheetId}";

    private static object StatusDropdownValidationRule()
    {
        return new
        {
            condition = new
            {
                type = "ONE_OF_LIST",
                values = StatusValues.Select(value => new { userEnteredValue = value }).ToArray()
            }
        };
    }

    private static object ListingsTableRowsProperties()
    {
        return new
        {
            headerColorStyle = RgbColorStyle(ListingsHeaderBackground),
            firstBandColorStyle = RgbColorStyle(ListingsFirstBandBackground),
            secondBandColorStyle = RgbColorStyle(ListingsSecondBandBackground)
        };
    }

    private static object RgbColorStyle(Color color)
    {
        return new { rgbColor = new { red = color.Red, green = color.Green, blue = color.Blue } };
    }

    private static object UpdateListingsTableRowsPropertiesRequest(string tableId)
    {
        return new
        {
            updateTable = new
            {
                table = new
                {
                    tableId,
                    rowsProperties = ListingsTableRowsProperties()
                },
                fields = "rowsProperties"
            }
        };
    }

    private static object ListingsHeaderFormatRequest(int sheetId, int columnCount)
    {
        return new
        {
            repeatCell = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = 0,
                    endRowIndex = 1,
                    startColumnIndex = 0,
                    endColumnIndex = columnCount
                },
                cell = new
                {
                    userEnteredFormat = new
                    {
                        backgroundColor = ListingsHeaderBackground,
                        horizontalAlignment = "LEFT",
                        verticalAlignment = "MIDDLE",
                        wrapStrategy = "WRAP",
                        textFormat = new
                        {
                            foregroundColor = ListingsHeaderForeground,
                            fontFamily = "Calibri",
                            fontSize = 11,
                            bold = true
                        }
                    }
                },
                fields = "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)"
            }
        };
    }

    private static object ListingsDataRowFormatRequest(int sheetId, int rowIndex, int columnCount)
    {
        var background = rowIndex % 2 == 1
            ? ListingsFirstBandBackground
            : ListingsSecondBandBackground;
        return new
        {
            repeatCell = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = rowIndex,
                    endRowIndex = rowIndex + 1,
                    startColumnIndex = 0,
                    endColumnIndex = columnCount
                },
                cell = new
                {
                    userEnteredFormat = new
                    {
                        backgroundColor = background,
                        horizontalAlignment = "LEFT",
                        verticalAlignment = "TOP",
                        wrapStrategy = "WRAP",
                        textFormat = new
                        {
                            foregroundColor = new Color(0, 0, 0),
                            fontFamily = "Calibri",
                            fontSize = 11
                        }
                    }
                },
                fields = "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)"
            }
        };
    }

    private static object[] ListingsDataRowFormatRequests(
        int sheetId,
        int startRowIndex,
        int endRowIndex,
        int columnCount)
    {
        var requests = new List<object>(Math.Max(endRowIndex - startRowIndex, 0));
        for (var rowIndex = startRowIndex; rowIndex < endRowIndex; rowIndex++)
        {
            requests.Add(ListingsDataRowFormatRequest(sheetId, rowIndex, columnCount));
        }

        return requests.ToArray();
    }

    private static object[] ListingsTableSurfaceFormatRequests(int sheetId, int columnCount)
    {
        return [ListingsHeaderFormatRequest(sheetId, columnCount)];
    }

    private static object[] ListingsTableColumnProperties(Column[] columns)
    {
        return columns.Select((column, index) =>
        {
            if (column.Name == "Status")
            {
                return (object)new
                {
                    columnIndex = index,
                    columnName = column.Name,
                    columnType = "DROPDOWN",
                    dataValidationRule = StatusDropdownValidationRule()
                };
            }

            return (object)new { columnIndex = index, columnName = column.Name };
        }).ToArray();
    }

    private static object AddListingsTableRequest(int sheetId, Column[] columns)
    {
        return new
        {
            addTable = new
            {
                table = new
                {
                    name = ListingsTableName(sheetId),
                    tableId = ListingsTableId(sheetId),
                    range = new
                    {
                        sheetId,
                        startRowIndex = 0,
                        endRowIndex = 1,
                        startColumnIndex = 0,
                        endColumnIndex = columns.Length
                    },
                    columnProperties = ListingsTableColumnProperties(columns),
                    rowsProperties = ListingsTableRowsProperties()
                }
            }
        };
    }

    private static object UpdateListingsTableStatusColumnRequest(string tableId, int statusIndex, string statusColumnName)
    {
        return new
        {
            updateTable = new
            {
                table = new
                {
                    tableId,
                    columnProperties = new[]
                    {
                        new
                        {
                            columnIndex = statusIndex,
                            columnName = statusColumnName,
                            columnType = "DROPDOWN",
                            dataValidationRule = StatusDropdownValidationRule()
                        }
                    }
                },
                fields = "columnProperties"
            }
        };
    }

    private static object ClearStatusDataValidationRequest(int sheetId, int statusIndex)
    {
        return new
        {
            setDataValidation = new
            {
                range = new
                {
                    sheetId,
                    startRowIndex = 1,
                    endRowIndex = 200,
                    startColumnIndex = statusIndex,
                    endColumnIndex = statusIndex + 1
                }
            }
        };
    }

    private static object[] FormatRequests(int sheetId, Column[] columns)
    {
        var statusIndex = Array.FindIndex(columns, column => column.Name == "Status");
        var usesListingsTable = statusIndex >= 0;
        var requests = new List<object>
        {
            ListingsHeaderFormatRequest(sheetId, columns.Length),
            new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "ROWS", startIndex = 0, endIndex = 200 },
                    properties = new { pixelSize = 21 },
                    fields = "pixelSize"
                }
            },
            BodyCellFormatRequest(sheetId, 1, 200, columns.Length)
        };

        if (!usesListingsTable)
        {
            requests.Add(new
            {
                addBanding = new
                {
                    bandedRange = new
                    {
                        range = new
                        {
                            sheetId,
                            startRowIndex = 0,
                            endRowIndex = 200,
                            startColumnIndex = 0,
                            endColumnIndex = columns.Length
                        },
                        rowProperties = new
                        {
                            headerColor = ListingsHeaderBackground,
                            firstBandColor = ListingsFirstBandBackground,
                            secondBandColor = ListingsSecondBandBackground
                        }
                    }
                }
            });
            requests.Add(new
            {
                setBasicFilter = new
                {
                    filter = new
                    {
                        range = new
                        {
                            sheetId,
                            startRowIndex = 0,
                            endRowIndex = 200,
                            startColumnIndex = 0,
                            endColumnIndex = columns.Length
                        }
                    }
                }
            });
        }

        for (var index = 0; index < columns.Length; index++)
        {
            var column = columns[index];
            requests.Add(new
            {
                updateDimensionProperties = new
                {
                    range = new { sheetId, dimension = "COLUMNS", startIndex = index, endIndex = index + 1 },
                    properties = new { pixelSize = column.Width },
                    fields = "pixelSize"
                }
            });
        }

        if (statusIndex >= 0)
        {
            requests.Add(AddListingsTableRequest(sheetId, columns));
            requests.AddRange(ListingsTableSurfaceFormatRequests(sheetId, columns.Length));
            requests.AddRange(StatusConditionalFormatRequests(sheetId, statusIndex));
        }

        return requests.ToArray();
    }

    private static object[] StatusConditionalFormatRequests(int sheetId, int statusIndex)
    {
        var requests = new List<object>();
        foreach (var status in StatusColors)
        {
            requests.Add(new
            {
                addConditionalFormatRule = new
                {
                    rule = new
                    {
                        ranges = new[]
                        {
                            new
                            {
                                sheetId,
                                startRowIndex = 1,
                                endRowIndex = 200,
                                startColumnIndex = statusIndex,
                                endColumnIndex = statusIndex + 1
                            }
                        },
                        booleanRule = new
                        {
                            condition = new
                            {
                                type = "TEXT_EQ",
                                values = new[] { new { userEnteredValue = status.Value } }
                            },
                            format = new
                            {
                                backgroundColor = status.Bg,
                                textFormat = new { foregroundColor = status.Fg, bold = true }
                            }
                        }
                    },
                    index = 0
                }
            });
        }

        return requests.ToArray();
    }

    private static object[] DeleteConditionalFormatRequests(int sheetId, int ruleCount)
    {
        var requests = new List<object>();
        for (var index = ruleCount - 1; index >= 0; index--)
        {
            requests.Add(new { deleteConditionalFormatRule = new { sheetId, index } });
        }

        return requests.ToArray();
    }

    private static string ColumnLetter(int zeroBasedIndex)
    {
        var quotient = zeroBasedIndex;
        var letter = "";
        do
        {
            letter = (char)('A' + quotient % 26) + letter;
            quotient = quotient / 26 - 1;
        }
        while (quotient >= 0);

        return letter;
    }

    private static int GrowGridSize(int current, int needed, int chunk = 100)
    {
        if (needed <= current)
        {
            return current;
        }

        if (chunk < 1)
        {
            chunk = 1;
        }

        return ((needed + chunk - 1) / chunk) * chunk;
    }

    private static object ExpandSheetGridRequest(int sheetId, int rowCount, int columnCount)
    {
        return new
        {
            updateSheetProperties = new
            {
                properties = new
                {
                    sheetId,
                    gridProperties = new
                    {
                        rowCount,
                        columnCount
                    }
                },
                fields = "gridProperties.rowCount,gridProperties.columnCount"
            }
        };
    }

    /// <summary>
    /// Makes sure the named tab has at least <paramref name="minColumns"/> columns (and optional rows) before
    /// any A1 range is read or written. Google rejects ranges past the grid with "exceeds grid limits", so
    /// every read or write that reaches beyond the oldest sheet layout goes through here first.
    /// Returns the tab's grid size after the change, or null when the tab does not exist.
    /// </summary>
    private async Task<(int SheetId, int RowCount, int ColumnCount)?> EnsureNamedSheetGridAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        int minColumns,
        int minRows,
        CancellationToken cancellationToken)
    {
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,title,gridProperties(rowCount,columnCount))",
            null,
            cancellationToken);
        var props = (meta.Sheets ?? [])
            .Select(item => item.Properties)
            .FirstOrDefault(item => item is not null && string.Equals(item.Title, sheetName, StringComparison.Ordinal));
        if (props is null)
        {
            return null;
        }

        var rowCount = props.GridProperties?.RowCount ?? 0;
        var columnCount = props.GridProperties?.ColumnCount ?? 0;
        var targetRows = Math.Max(rowCount, minRows);
        var targetColumns = Math.Max(columnCount, minColumns);
        if (targetRows == rowCount && targetColumns == columnCount)
        {
            return (props.SheetId, rowCount, columnCount);
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = new[] { ExpandSheetGridRequest(props.SheetId, targetRows, targetColumns) } },
            cancellationToken);
        return (props.SheetId, targetRows, targetColumns);
    }

    private async Task EnsureSheetGridCapacityAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        int neededRowCount,
        int neededColumnCount,
        CancellationToken cancellationToken)
    {
        var meta = await SendJson<SpreadsheetList>(
            accessToken,
            HttpMethod.Get,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}?fields=sheets.properties(sheetId,gridProperties(rowCount,columnCount))",
            null,
            cancellationToken);
        var sheet = (meta.Sheets ?? [])
            .Select(item => item.Properties)
            .FirstOrDefault(properties => properties is not null && properties.SheetId == sheetId);
        if (sheet is null)
        {
            throw new GoogleOAuthException("Sheet was not found.");
        }

        var currentRowCount = sheet.GridProperties?.RowCount ?? 0;
        var currentColumnCount = sheet.GridProperties?.ColumnCount ?? 0;
        var targetRowCount = GrowGridSize(currentRowCount, neededRowCount);
        var targetColumnCount = GrowGridSize(currentColumnCount, neededColumnCount, chunk: 1);
        if (targetRowCount <= currentRowCount && targetColumnCount <= currentColumnCount)
        {
            return;
        }

        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://sheets.googleapis.com/v4/spreadsheets/{spreadsheetId}:batchUpdate",
            new { requests = new[] { ExpandSheetGridRequest(sheetId, targetRowCount, targetColumnCount) } },
            cancellationToken);
    }

    private async Task<T> SendJson<T>(
        string accessToken,
        HttpMethod method,
        string url,
        object? body,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(method, url);
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        if (body is not null)
        {
            request.Content = new StringContent(JsonSerializer.Serialize(body, JsonOptions), Encoding.UTF8, "application/json");
        }

        using var response = await _http.SendAsync(request, cancellationToken);
        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new GoogleOAuthException(ReadGoogleError(payload, "Google Sheets request failed."));
        }

        if (typeof(T) == typeof(object) || string.IsNullOrWhiteSpace(payload))
        {
            return default!;
        }

        return JsonSerializer.Deserialize<T>(payload, JsonOptions)
            ?? throw new GoogleOAuthException("Google Sheets returned an empty payload.");
    }

    private static string ReadGoogleError(string payload, string fallback)
    {
        try
        {
            var error = JsonSerializer.Deserialize<GoogleErrorEnvelope>(payload, JsonOptions);
            if (!string.IsNullOrWhiteSpace(error?.Error?.Message))
            {
                return error.Error.Message;
            }
        }
        catch (JsonException)
        {
        }

        return fallback;
    }

    private static string ValuesRange(string sheetName, string cells)
    {
        return Uri.EscapeDataString(SheetRange(sheetName, cells));
    }

    private static string SheetRange(string sheetName, string cells)
    {
        return $"'{sheetName.Replace("'", "''", StringComparison.Ordinal)}'!{cells}";
    }

    private static string ToHyperlinkFormulaIfUrl(string value)
    {
        return ExtractHyperlinkUri(value) ?? value;
    }

    private static string? ExtractHyperlinkUri(string value)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            return null;
        }

        var trimmed = value.Trim();
        if (trimmed.StartsWith("=HYPERLINK(", StringComparison.OrdinalIgnoreCase))
        {
            var firstQuote = trimmed.IndexOf('"');
            var secondQuote = firstQuote >= 0 ? trimmed.IndexOf('"', firstQuote + 1) : -1;
            if (firstQuote >= 0 && secondQuote > firstQuote)
            {
                trimmed = trimmed[(firstQuote + 1)..secondQuote].Replace("\"\"", "\"", StringComparison.Ordinal);
            }
        }

        if (Uri.TryCreate(trimmed, UriKind.Absolute, out var absolute)
            && (absolute.Scheme == Uri.UriSchemeHttp || absolute.Scheme == Uri.UriSchemeHttps))
        {
            return absolute.AbsoluteUri;
        }

        if (Uri.TryCreate($"https://{trimmed}", UriKind.Absolute, out var prefixed)
            && (prefixed.Host.Contains('.', StringComparison.Ordinal) || prefixed.Host.Contains(':', StringComparison.Ordinal)))
        {
            return prefixed.AbsoluteUri;
        }

        return null;
    }

    /// <summary>
    /// Where each field sits on a profile tab, found from its header row. Main tabs are upgraded to the current
    /// layout, but archive tabs (and a main tab not upgraded yet) keep the layout they were made with.
    /// </summary>
    private sealed record ProfileLayout(int Company, int Position, int Link, int Jd, int Salary, int Download, int Status)
    {
        /// <summary>Splits values read from A1: the first row is the header, the rest are data rows from row 2.</summary>
        public static (ProfileLayout Layout, IReadOnlyList<List<JsonElement>> Rows) Split(List<List<JsonElement>>? values)
        {
            if (values is not { Count: > 0 })
            {
                return (FromHeader([]), []);
            }

            return (FromHeader(values[0]), values.Skip(1).ToArray());
        }

        public static ProfileLayout FromHeader(List<JsonElement> header)
        {
            var names = header.Select((_, index) => Cell(header, index).Trim()).ToArray();
            var columns = ColumnsFor(JobWorkbookKind.Profile);
            int Find(string name, bool optional = false)
            {
                var found = Array.FindIndex(names, value => string.Equals(value, name, StringComparison.OrdinalIgnoreCase));
                if (found >= 0)
                {
                    return found;
                }

                // A tab with a header but without this column (e.g. an old tab without Salary range) has none.
                if (optional && names.Any(value => value.Length > 0))
                {
                    return -1;
                }

                return Array.FindIndex(columns, column => column.Name == name);
            }

            return new ProfileLayout(
                Find("Company Name"),
                Find("Position"),
                Find("Link"),
                Find("JD"),
                Find(ProfileSalaryColumnName, optional: true),
                Find("Download"),
                Find("Status"));
        }

        public JobListingRow ToListing(List<JsonElement> row)
        {
            return new JobListingRow(
                Cell(row, Company),
                Cell(row, Position),
                Cell(row, Link),
                Cell(row, Jd),
                Cell(row, Download),
                Cell(row, Status),
                SalaryRange: Cell(row, Salary));
        }
    }

    private static JobListingRow ToListing(List<JsonElement> row)
    {
        return new JobListingRow(
            Cell(row, 0),
            Cell(row, 1),
            Cell(row, 2),
            Cell(row, 3),
            Cell(row, 4),
            Cell(row, 5));
    }

    private static string Cell(List<JsonElement> row, int index)
    {
        if (index < 0 || index >= row.Count)
        {
            return string.Empty;
        }

        var cell = row[index];
        return cell.ValueKind switch
        {
            JsonValueKind.String => cell.GetString() ?? string.Empty,
            JsonValueKind.Number => cell.ToString(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => string.Empty
        };
    }

    private sealed class ValuesAppendResponse
    {
        public ValuesAppendUpdates? Updates { get; set; }
    }

    private sealed class ValuesAppendUpdates
    {
        public string? UpdatedRange { get; set; }
    }

    private sealed record Column(string Name, int Width);

    private sealed record Color(double Red, double Green, double Blue);

    private sealed class SpreadsheetCreated
    {
        public string? SpreadsheetId { get; set; }

        public string? SpreadsheetUrl { get; set; }

        public List<SheetEnvelope>? Sheets { get; set; }
    }

    private sealed class DriveFileCreated
    {
        public string? Id { get; set; }
    }

    private sealed class SpreadsheetList
    {
        public List<SheetEnvelope>? Sheets { get; set; }
    }

    private sealed class SheetEnvelope
    {
        public SheetProps? Properties { get; set; }

        public List<ProtectedRangeInfo>? ProtectedRanges { get; set; }

        public List<BandedRangeInfo>? BandedRanges { get; set; }

        public List<TableInfo>? Tables { get; set; }

        public List<ConditionalFormatInfo>? ConditionalFormats { get; set; }

        public BasicFilterInfo? BasicFilter { get; set; }
    }

    private sealed class BasicFilterInfo
    {
        public GridRangeInfo? Range { get; set; }
    }

    private sealed class SpreadsheetMeta
    {
        public SpreadsheetMetaProps? Properties { get; set; }

        public List<SheetEnvelope>? Sheets { get; set; }
    }

    private sealed class SpreadsheetMetaProps
    {
        public string? TimeZone { get; set; }
    }

    private sealed class BatchSheetValues
    {
        public List<SheetValues>? ValueRanges { get; set; }
    }

    private sealed class ConditionalFormatInfo
    {
    }

    private sealed class BandedRangeInfo
    {
        public int BandedRangeId { get; set; }

        public GridRangeInfo? Range { get; set; }
    }

    private sealed class TableInfo
    {
        public string? TableId { get; set; }

        public string? Name { get; set; }

        public GridRangeInfo? Range { get; set; }

        public List<TableColumnProperty>? ColumnProperties { get; set; }
    }

    private sealed class TableColumnProperty
    {
        public int? ColumnIndex { get; set; }

        public string? ColumnName { get; set; }

        public string? ColumnType { get; set; }
    }

    private sealed class GridRangeInfo
    {
        public int? SheetId { get; set; }

        public int? StartRowIndex { get; set; }

        public int? EndRowIndex { get; set; }

        public int? StartColumnIndex { get; set; }

        public int? EndColumnIndex { get; set; }
    }

    private sealed class ProtectedRangeInfo
    {
        public int ProtectedRangeId { get; set; }

        public string? Description { get; set; }

        public List<GridRangeInfo>? UnprotectedRanges { get; set; }
    }

    private sealed class SheetProps
    {
        public int SheetId { get; set; }

        public string? Title { get; set; }

        public GridProps? GridProperties { get; set; }
    }

    private sealed class GridProps
    {
        public int RowCount { get; set; }

        public int ColumnCount { get; set; }
    }

    private sealed class SheetValues
    {
        public List<List<JsonElement>>? Values { get; set; }
    }

    private sealed class GoogleErrorEnvelope
    {
        public GoogleErrorBody? Error { get; set; }
    }

    private sealed class GoogleErrorBody
    {
        public string? Message { get; set; }
    }
}
