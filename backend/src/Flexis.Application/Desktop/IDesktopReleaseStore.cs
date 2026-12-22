namespace Flexis.Application.Desktop;

/// <summary>A published Flexis Desktop version: the Windows installer and its updater signature.</summary>
public sealed record DesktopRelease(
    string Version,
    string Notes,
    DateTimeOffset PublishedAt,
    string FileName,
    long Size,
    string Signature);

public interface IDesktopReleaseStore
{
    /// <summary>Newest first.</summary>
    Task<IReadOnlyList<DesktopRelease>> ListAsync(CancellationToken cancellationToken);

    Task SaveAsync(
        string version,
        string notes,
        string fileName,
        Stream installer,
        string signature,
        CancellationToken cancellationToken);

    /// <summary>Null when that version or file does not exist.</summary>
    Stream? OpenInstaller(string version, string fileName);
}
