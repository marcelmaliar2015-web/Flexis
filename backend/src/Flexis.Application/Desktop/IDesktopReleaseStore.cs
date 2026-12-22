namespace Flexis.Application.Desktop;

/// <summary>A published Flexis Desktop version: the Windows installer and its updater signature.</summary>
/// <param name="Critical">Installed by the app as soon as it is found, even when the user turned automatic updates off
/// (security fixes, or a server change older versions can't work with).</param>
public sealed record DesktopRelease(
    string Version,
    string Notes,
    DateTimeOffset PublishedAt,
    string FileName,
    long Size,
    string Signature,
    bool Critical = false)
{
    /// <summary>"beta" for pre-releases (1.2.0-beta.1), else "stable".</summary>
    public string Channel => Version.Contains('-') ? "beta" : "stable";
}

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
        bool critical,
        CancellationToken cancellationToken);

    /// <summary>Null when that version or file does not exist.</summary>
    Stream? OpenInstaller(string version, string fileName);
}
