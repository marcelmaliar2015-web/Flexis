namespace Flexis.Application.Google;

public static class FlexisDriveLayout
{
    public const string RootName = "Flexis";

    public const string WorkspaceName = "Job Application";

    public const string ProfilesName = "Profiles";

    public const string SourcesName = "Sources";

    public const string RootDescription = "Flexis workspace. Created automatically for files this app stores in Drive.";

    public const string WorkspaceDescription = "Spreadsheets Flexis creates for Job Application.";

    public const string ProfilesDescription = "One Google Sheet per profile.";

    public const string SourcesDescription = "One Google Sheet per source. Location tabs stay inside each workbook.";

    public const string JobMasterFileName = "job-master";

    public const string JobMasterDescription = "Flexis job master workbook for resume generation profile management.";

    public const string ResumesName = "Resumes";

    public const string ResumesDescription =
        "Generated resume PDFs, one folder per profile. Files are shared as anyone with the link can view.";

    public const string SearchBaseFileName = "search-base";

    public const string SearchBaseSheetName = "Main";

    public const string SearchBaseDescription =
        "Shared listing search base. Same columns as a profile main sheet plus Profile.";
}

public sealed record FlexisDriveFolders(
    string RootFolderId,
    string WorkspaceFolderId,
    string ProfilesFolderId,
    string SourcesFolderId);

public sealed record DriveUploadedFile(string FileId, string WebViewLink);

public interface IGoogleDriveGateway
{
    Task<DriveUploadedFile> UploadFileAsync(
        string accessToken,
        string name,
        string mimeType,
        byte[] content,
        string parentFolderId,
        string description,
        CancellationToken cancellationToken);

    /// <summary>Shares a file as "anyone with the link can view".</summary>
    Task MakeFilePublicAsync(string accessToken, string fileId, CancellationToken cancellationToken);

    /// <summary>Moves a file Flexis created to the trash. Missing files are ignored.</summary>
    Task TrashFileAsync(string accessToken, string fileId, CancellationToken cancellationToken);

    Task<bool> FolderIsActiveAsync(string accessToken, string folderId, CancellationToken cancellationToken);

    Task<string> CreateFolderAsync(
        string accessToken,
        string name,
        string? parentFolderId,
        string description,
        CancellationToken cancellationToken);

    Task<string?> FindFolderAsync(
        string accessToken,
        string name,
        string? parentFolderId,
        CancellationToken cancellationToken);

    Task<string?> FindSpreadsheetAsync(
        string accessToken,
        string name,
        string parentFolderId,
        CancellationToken cancellationToken);

    Task<bool> SpreadsheetIsActiveAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task<string?> GetSpreadsheetModifiedTimeAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken);

    Task MoveFileToFolderAsync(
        string accessToken,
        string fileId,
        string folderId,
        CancellationToken cancellationToken,
        bool required = false);
}
