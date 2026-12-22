using System.Net;
using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Flexis.Application.Common;
using Flexis.Application.Google;

namespace Flexis.Infrastructure.Google;

internal sealed class GoogleDriveClient : IGoogleDriveGateway
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull
    };

    private readonly HttpClient _http;

    public GoogleDriveClient(HttpClient http)
    {
        _http = http;
        _http.Timeout = TimeSpan.FromSeconds(60);
    }

    public async Task<bool> FolderIsActiveAsync(
        string accessToken,
        string folderId,
        CancellationToken cancellationToken)
    {
        var file = await GetFileAsync(accessToken, folderId, "id,mimeType,trashed", cancellationToken);
        return file is not null
            && file.Trashed != true
            && string.Equals(file.MimeType, "application/vnd.google-apps.folder", StringComparison.Ordinal);
    }

    public async Task<string> CreateFolderAsync(
        string accessToken,
        string name,
        string? parentFolderId,
        string description,
        CancellationToken cancellationToken)
    {
        var body = new
        {
            name,
            description,
            mimeType = "application/vnd.google-apps.folder",
            parents = string.IsNullOrWhiteSpace(parentFolderId) ? null : new[] { parentFolderId }
        };
        var created = await SendJson<DriveFile>(
            accessToken,
            HttpMethod.Post,
            "https://www.googleapis.com/drive/v3/files?fields=id",
            body,
            cancellationToken);
        if (string.IsNullOrWhiteSpace(created.Id))
        {
            throw new GoogleOAuthException("Google Drive did not return a folder.");
        }

        return created.Id;
    }

    public async Task<string?> FindFolderAsync(
        string accessToken,
        string name,
        string? parentFolderId,
        CancellationToken cancellationToken)
    {
        var parent = string.IsNullOrWhiteSpace(parentFolderId) ? "root" : parentFolderId;
        var query =
            $"name = '{EscapeDriveQuery(name)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false and '{EscapeDriveQuery(parent)}' in parents";
        var listed = await SendJson<DriveFileList>(
            accessToken,
            HttpMethod.Get,
            $"https://www.googleapis.com/drive/v3/files?q={Uri.EscapeDataString(query)}&fields=files(id)&pageSize=1&orderBy=createdTime",
            null,
            cancellationToken);
        var id = listed?.Files?.FirstOrDefault()?.Id;
        return string.IsNullOrWhiteSpace(id) ? null : id;
    }

    public async Task<string?> FindSpreadsheetAsync(
        string accessToken,
        string name,
        string parentFolderId,
        CancellationToken cancellationToken)
    {
        var query =
            $"name = '{EscapeDriveQuery(name)}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false and '{EscapeDriveQuery(parentFolderId)}' in parents";
        var listed = await SendJson<DriveFileList>(
            accessToken,
            HttpMethod.Get,
            $"https://www.googleapis.com/drive/v3/files?q={Uri.EscapeDataString(query)}&fields=files(id)&pageSize=1&orderBy=createdTime",
            null,
            cancellationToken);
        var id = listed?.Files?.FirstOrDefault()?.Id;
        return string.IsNullOrWhiteSpace(id) ? null : id;
    }

    public async Task<bool> SpreadsheetIsActiveAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var file = await GetFileAsync(accessToken, spreadsheetId, "id,mimeType,trashed", cancellationToken);
        return file is not null
            && file.Trashed != true
            && string.Equals(file.MimeType, "application/vnd.google-apps.spreadsheet", StringComparison.Ordinal);
    }

    public async Task<string?> GetSpreadsheetModifiedTimeAsync(
        string accessToken,
        string spreadsheetId,
        CancellationToken cancellationToken)
    {
        var file = await GetFileAsync(
            accessToken,
            spreadsheetId,
            "id,mimeType,trashed,modifiedTime",
            cancellationToken);
        if (file is null
            || file.Trashed == true
            || !string.Equals(file.MimeType, "application/vnd.google-apps.spreadsheet", StringComparison.Ordinal))
        {
            return null;
        }

        return file.ModifiedTime;
    }

    public async Task MoveFileToFolderAsync(
        string accessToken,
        string fileId,
        string folderId,
        CancellationToken cancellationToken,
        bool required = false)
    {
        var file = await GetFileAsync(accessToken, fileId, "id,parents,trashed", cancellationToken);
        if (file is null || file.Trashed == true)
        {
            if (required)
            {
                throw new GoogleOAuthException(
                    file?.Trashed == true
                        ? "That Google Drive file is in the trash."
                        : "Google Drive could not find that file.");
            }

            return;
        }

        var parents = file.Parents ?? [];
        if (parents.Count == 1 && string.Equals(parents[0], folderId, StringComparison.Ordinal))
        {
            return;
        }

        var remove = parents
            .Where(parent => !string.Equals(parent, folderId, StringComparison.Ordinal))
            .Append("root")
            .Distinct(StringComparer.Ordinal)
            .Select(Uri.EscapeDataString);
        var query =
            $"addParents={Uri.EscapeDataString(folderId)}&removeParents={string.Join(',', remove)}&fields=id,parents&supportsAllDrives=true";

        await SendJson<DriveFile>(
            accessToken,
            HttpMethod.Patch,
            $"https://www.googleapis.com/drive/v3/files/{Uri.EscapeDataString(fileId)}?{query}",
            new { },
            cancellationToken);
    }

    public async Task<DriveUploadedFile> UploadFileAsync(
        string accessToken,
        string name,
        string mimeType,
        byte[] content,
        string parentFolderId,
        string description,
        CancellationToken cancellationToken)
    {
        var metadata = JsonSerializer.Serialize(
            new { name, description, mimeType, parents = new[] { parentFolderId } },
            JsonOptions);
        using var body = new MultipartContent("related");
        body.Add(new StringContent(metadata, Encoding.UTF8, "application/json"));
        var file = new ByteArrayContent(content);
        file.Headers.ContentType = new MediaTypeHeaderValue(mimeType);
        body.Add(file);

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        request.Content = body;
        using var response = await _http.SendAsync(request, cancellationToken);
        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new GoogleOAuthException(ReadGoogleError(payload, "Google Drive upload failed."));
        }

        var uploaded = JsonSerializer.Deserialize<DriveFile>(payload, JsonOptions);
        if (string.IsNullOrWhiteSpace(uploaded?.Id))
        {
            throw new GoogleOAuthException("Google Drive did not return the uploaded file.");
        }

        var link = string.IsNullOrWhiteSpace(uploaded.WebViewLink)
            ? $"https://drive.google.com/file/d/{uploaded.Id}/view"
            : uploaded.WebViewLink;
        return new DriveUploadedFile(uploaded.Id, link);
    }

    public async Task MakeFilePublicAsync(string accessToken, string fileId, CancellationToken cancellationToken)
    {
        await SendJson<object>(
            accessToken,
            HttpMethod.Post,
            $"https://www.googleapis.com/drive/v3/files/{Uri.EscapeDataString(fileId)}/permissions?supportsAllDrives=true&fields=id",
            new { role = "reader", type = "anyone", allowFileDiscovery = false },
            cancellationToken);
    }

    public async Task TrashFileAsync(string accessToken, string fileId, CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(
            HttpMethod.Patch,
            $"https://www.googleapis.com/drive/v3/files/{Uri.EscapeDataString(fileId)}?supportsAllDrives=true&fields=id");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        request.Content = new StringContent("{\"trashed\":true}", Encoding.UTF8, "application/json");
        using var response = await _http.SendAsync(request, cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound || response.IsSuccessStatusCode)
        {
            return;
        }

        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        throw new GoogleOAuthException(ReadGoogleError(payload, "Google Drive could not trash the file."));
    }

    private async Task<DriveFile?> GetFileAsync(
        string accessToken,
        string fileId,
        string fields,
        CancellationToken cancellationToken)
    {
        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"https://www.googleapis.com/drive/v3/files/{Uri.EscapeDataString(fileId)}?fields={fields}&supportsAllDrives=true");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        using var response = await _http.SendAsync(request, cancellationToken);
        if (response.StatusCode == HttpStatusCode.NotFound)
        {
            return null;
        }

        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        if (!response.IsSuccessStatusCode)
        {
            throw new GoogleOAuthException(ReadGoogleError(payload, "Google Drive request failed."));
        }

        return JsonSerializer.Deserialize<DriveFile>(payload, JsonOptions);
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
            throw new GoogleOAuthException(ReadGoogleError(payload, "Google Drive request failed."));
        }

        if (typeof(T) == typeof(object) || string.IsNullOrWhiteSpace(payload))
        {
            return default!;
        }

        return JsonSerializer.Deserialize<T>(payload, JsonOptions)
            ?? throw new GoogleOAuthException("Google Drive returned an empty payload.");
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

    private static string EscapeDriveQuery(string value)
    {
        return value.Replace("\\", "\\\\", StringComparison.Ordinal).Replace("'", "\\'", StringComparison.Ordinal);
    }

    private sealed class DriveFile
    {
        public string? Id { get; set; }

        public string? MimeType { get; set; }

        public string? ModifiedTime { get; set; }

        public bool? Trashed { get; set; }

        public string? WebViewLink { get; set; }

        [JsonPropertyName("parents")]
        public List<string>? Parents { get; set; }
    }

    private sealed class DriveFileList
    {
        public List<DriveFile>? Files { get; set; }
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
