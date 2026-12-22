namespace Flexis.Application.Google;

public enum JobWorkbookKind
{
    Profile,
    Source,
    SearchBase
}

public sealed record CreatedSpreadsheet(string SpreadsheetId, string SpreadsheetUrl);

public sealed record SpreadsheetSheet(int SheetId, string Name);

public sealed record JobListingRow(
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string Download = "",
    string Status = "",
    DateTimeOffset? AddedAt = null,
    string SalaryRange = "")
{
    public bool IsEmpty =>
        string.IsNullOrWhiteSpace(CompanyName)
        && string.IsNullOrWhiteSpace(Position)
        && string.IsNullOrWhiteSpace(Link)
        && string.IsNullOrWhiteSpace(Jd);
}

public sealed record SearchBaseListingRow(
    string CompanyName,
    string Position,
    string Link,
    string Jd,
    string Download,
    string Status,
    string Issue,
    string Profile)
{
    public bool IsEmpty =>
        string.IsNullOrWhiteSpace(CompanyName)
        && string.IsNullOrWhiteSpace(Position)
        && string.IsNullOrWhiteSpace(Link)
        && string.IsNullOrWhiteSpace(Jd)
        && string.IsNullOrWhiteSpace(Profile);
}

public sealed record ProfileListingStatusUpdate(int RowNumber, string Status);

public sealed record JobListingSheetRow(int RowNumber, JobListingRow Listing);

/// <summary>
/// One source location tab after Flexis checked its Added column: listing rows,
/// how many blank Added cells were just filled, and the newest Added value shown in the sheet.
/// AddedColumn is false when column E holds something else and was left alone.
/// </summary>
/// <summary>Company Name and Added time (UTC; null when the cell is blank or not a date) of one source row.</summary>
public sealed record SourceCompanyRow(int RowNumber, string Company, DateTimeOffset? AddedAt);

public sealed record SourceTabStamp(int SheetId, string Name, int Rows, int Stamped, string? LastAdded, bool AddedColumn);

public interface IGoogleSheetsWorkspace
{
    Task<CreatedSpreadsheet> CreateWorkbookAsync(
        string accessToken,
        string fileName,
        string firstSheetName,
        JobWorkbookKind kind,
        string parentFolderId,
        CancellationToken cancellationToken);

    Task RenameFileAsync(
        string accessToken,
        string spreadsheetId,
        string fileName,
        CancellationToken cancellationToken);

    Task RenameSheetAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        string name,
        CancellationToken cancellationToken);

    Task<SpreadsheetSheet> AddSourceLocationSheetAsync(
        string accessToken,
        string spreadsheetId,
        string name,
        CancellationToken cancellationToken);

    Task<SpreadsheetSheet> ReplaceProfileMainSheetAsync(
        string accessToken,
        string spreadsheetId,
        int currentMainSheetId,
        string archiveTabName,
        string newMainTabName,
        CancellationToken cancellationToken);

    Task DeleteSheetAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<SpreadsheetSheet>> ListSheetsAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task DeleteFileAsync(string accessToken, string spreadsheetId, CancellationToken cancellationToken);

    Task SetFixedRowHeightAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task RemoveStatusColumnAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task ProtectWorkbookAsync(
        string accessToken,
        string spreadsheetId,
        string ownerEmail,
        JobWorkbookKind kind,
        CancellationToken cancellationToken);

    /// <summary>
    /// Brings a profile main tab up to the current layout: inserts the Salary range column after JD (filled from
    /// each row's JD) and adds the Added column, on tabs made before they existed. No-op when both are present.
    /// </summary>
    Task EnsureProfileAddedColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken);

    /// <summary>
    /// Reads the Added column as UTC times, keyed by sheet row number (Source: column E, Profile: column H).
    /// Rows without a readable time are left out.
    /// </summary>
    /// <summary>
    /// Sets the "Applied after posting" column of a profile main tab: row number → text; rows not listed are
    /// cleared. Only changed cells are written. Returns how many cells changed (0 when the tab lacks the column).
    /// </summary>
    Task<int> WriteProfileAppliedAfterAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        IReadOnlyDictionary<int, string> valuesByRow,
        CancellationToken cancellationToken);

    /// <summary>Sets the "ID" column of a profile main tab: row number → job ID; rows not listed are cleared.
    /// Writes only cells that differ and returns how many. Returns 0 when the tab has no ID column yet.</summary>
    Task<int> WriteProfileListingIdsAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        IReadOnlyDictionary<int, string> valuesByRow,
        CancellationToken cancellationToken);

    /// <summary>
    /// Added time per row for profile tabs, finding the "Added" column by header on each tab (archive tabs keep
    /// older layouts). Tab name → (sheet row number → UTC time). Tabs without an Added column map to empty.
    /// </summary>
    Task<IReadOnlyDictionary<string, IReadOnlyDictionary<int, DateTimeOffset>>> ReadProfileAddedByTabAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyList<string> sheetNames,
        CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<int, DateTimeOffset>> ReadAddedTimesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        JobWorkbookKind kind,
        CancellationToken cancellationToken);

    /// <summary>Writes Added times into column H of a profile tab.</summary>
    Task WriteProfileAddedTimesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyDictionary<int, DateTimeOffset> addedByRow,
        CancellationToken cancellationToken);

    /// <summary>
    /// Adds the Added column (E) to source location tabs that lack it and writes the current
    /// time into blank Added cells of rows that have data. sheetName null means every tab.
    /// </summary>
    Task<IReadOnlyList<SourceTabStamp>> StampSourceRowsAsync(
        string accessToken,
        string spreadsheetId,
        string? sheetName,
        DateTimeOffset now,
        CancellationToken cancellationToken);

    /// <summary>
    /// Appends rows to a source location tab after its last filled row, writing Company Name,
    /// Position, Link, JD as plain text and Added (E) as the given time. Never replaces rows.
    /// Returns the first sheet row written.
    /// </summary>
    Task<IReadOnlyList<SourceCompanyRow>> ReadSourceCompaniesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    Task<int> AppendSourceRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<JobListingRow> rows,
        DateTimeOffset now,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<JobListingRow>> ReadListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<JobListingSheetRow>> ReadListingSheetRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    /// <summary>
    /// Row numbers on a profile main tab that Flexis has locked: after a pipeline update only rows still in the
    /// source keep an editable Status cell, so a row whose Status cell is protected counts as locked.
    /// Returns an empty set when the tab has no Flexis lock.
    /// </summary>
    Task<IReadOnlySet<int>> ReadLockedRowNumbersAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyCollection<int> rowNumbers,
        CancellationToken cancellationToken);

    /// <summary>Profile main-tab listings with Link and Download resolved to URLs (hyperlink formulas unwrapped).</summary>
    Task<IReadOnlyList<JobListingSheetRow>> ReadProfileListingRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    /// <summary>Writes a clickable URL into the Download column of one profile main-tab row.</summary>
    Task WriteListingDownloadAsync(
        string accessToken,
        string spreadsheetId,
        int sheetId,
        int rowNumber,
        string url,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<JobListingSheetRow>> CompactListingRowsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<JobListingRow>> ReadProfileListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    Task EnsureProfileStatusDropdownAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task EnsureProfileMainStatusColumnAsync(
        string accessToken,
        string spreadsheetId,
        string mainSheetName,
        CancellationToken cancellationToken);

    Task SetProfileListingStatusesAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<ProfileListingStatusUpdate> updates,
        CancellationToken cancellationToken);

    Task AppendListingsAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        IReadOnlyList<JobListingRow> rows,
        CancellationToken cancellationToken);

    Task RewriteUrlColumnsAsHyperlinksAsync(
        string accessToken,
        string spreadsheetId,
        string sheetName,
        CancellationToken cancellationToken);

    Task EnsureProfileInfoSheetAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task<IReadOnlyDictionary<string, string>> ReadProfileInfoAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task WriteProfileInfoAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyDictionary<string, string> values,
        CancellationToken cancellationToken);

    Task<CreatedSpreadsheet> EnsureJobMasterWorkbookAsync(
        string accessToken,
        string rootFolderId,
        string? existingSpreadsheetId,
        CancellationToken cancellationToken);

    Task SyncJobMasterProfileManagementAsync(
        string accessToken,
        string spreadsheetId,
        IReadOnlyList<JobMasterProfileRow> rows,
        CancellationToken cancellationToken);

    Task<CreatedSpreadsheet> EnsureSearchBaseWorkbookAsync(
        string accessToken,
        string workspaceFolderId,
        string? existingSpreadsheetId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<SearchBaseListingRow>> ReadSearchBaseListingsAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);
}

public sealed record JobMasterProfileRow(
    string Name,
    string Tab,
    string Sheet,
    string Prompt,
    int? ResumeStyle,
    string Owner);

