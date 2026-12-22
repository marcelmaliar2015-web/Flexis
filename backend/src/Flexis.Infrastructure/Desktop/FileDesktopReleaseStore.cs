using System.Text.Json;
using Flexis.Application.Desktop;
using Microsoft.Extensions.Configuration;

namespace Flexis.Infrastructure.Desktop;

/// <summary>
/// Flexis Desktop releases on disk: {root}/{version}/release.json plus the installer. Root is Desktop:ReleasesPath,
/// by default ~/.local/share/flexis/desktop-releases (outside the repo).
/// </summary>
internal sealed class FileDesktopReleaseStore : IDesktopReleaseStore
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    private readonly string _root;

    public FileDesktopReleaseStore(IConfiguration configuration)
    {
        var configured = configuration["Desktop:ReleasesPath"];
        _root = string.IsNullOrWhiteSpace(configured)
            ? Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "flexis", "desktop-releases")
            : configured;
    }

    public async Task<IReadOnlyList<DesktopRelease>> ListAsync(CancellationToken cancellationToken)
    {
        if (!Directory.Exists(_root))
        {
            return [];
        }

        var releases = new List<DesktopRelease>();
        foreach (var directory in Directory.EnumerateDirectories(_root))
        {
            var manifest = Path.Combine(directory, "release.json");
            if (!File.Exists(manifest))
            {
                continue;
            }

            await using var stream = File.OpenRead(manifest);
            var release = await JsonSerializer.DeserializeAsync<DesktopRelease>(stream, Json, cancellationToken);
            if (release is not null
                && DesktopVersions.IsValid(release.Version)
                && File.Exists(Path.Combine(directory, release.FileName)))
            {
                releases.Add(release);
            }
        }

        releases.Sort((left, right) => DesktopVersions.Compare(right.Version, left.Version));
        return releases;
    }

    public async Task SaveAsync(
        string version,
        string notes,
        string fileName,
        Stream installer,
        string signature,
        bool critical,
        CancellationToken cancellationToken)
    {
        var safeName = SafeFileName(fileName) ?? throw new ArgumentException("Invalid installer file name.", nameof(fileName));
        var directory = VersionDirectory(version) ?? throw new ArgumentException("Invalid version.", nameof(version));
        Directory.CreateDirectory(directory);

        // Write to temporary names first so a half-uploaded release is never served.
        var installerPath = Path.Combine(directory, safeName);
        var partial = installerPath + ".partial";
        await using (var target = File.Create(partial))
        {
            await installer.CopyToAsync(target, cancellationToken);
        }

        File.Move(partial, installerPath, overwrite: true);
        var release = new DesktopRelease(
            version,
            notes.Trim(),
            DateTimeOffset.UtcNow,
            safeName,
            new FileInfo(installerPath).Length,
            signature,
            critical);
        var manifest = Path.Combine(directory, "release.json");
        await File.WriteAllTextAsync(manifest + ".partial", JsonSerializer.Serialize(release, Json), cancellationToken);
        File.Move(manifest + ".partial", manifest, overwrite: true);
    }

    public Stream? OpenInstaller(string version, string fileName)
    {
        var directory = VersionDirectory(version);
        var safeName = SafeFileName(fileName);
        if (directory is null || safeName is null || safeName != fileName)
        {
            return null;
        }

        var path = Path.Combine(directory, safeName);
        return File.Exists(path) ? File.OpenRead(path) : null;
    }

    /// <summary>The version's folder, or null for anything that isn't a plain version (no path tricks).</summary>
    private string? VersionDirectory(string version)
    {
        var clean = version.Trim().TrimStart('v', 'V');
        return DesktopVersions.IsValid(clean) ? Path.Combine(_root, clean) : null;
    }

    private static string? SafeFileName(string fileName)
    {
        var name = Path.GetFileName(fileName ?? string.Empty);
        return name.Length is > 0 and <= 200
            && name.All(ch => char.IsAsciiLetterOrDigit(ch) || ch is '.' or '_' or '-')
            && name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)
                ? name
                : null;
    }
}
