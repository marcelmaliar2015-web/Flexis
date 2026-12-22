namespace Flexis.Domain.JobApplication;

/// <summary>
/// A job's permanent Flexis ID (<see cref="Code"/>, for example FX-00123). Given once a listing on a profile has
/// both a job link and a resume (Download), and never reused: the number stays with that profile and listing even
/// after the row is archived or removed, so a resume can always be traced back to its job.
/// </summary>
public sealed class JobListingIdentity
{
    public const string Prefix = "FX-";

    private JobListingIdentity()
    {
        ListingKey = string.Empty;
        ProfileName = string.Empty;
        CompanyName = string.Empty;
        Position = string.Empty;
        Link = string.Empty;
        ResumeUrl = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    /// <summary>Per-user sequence, starting at 1.</summary>
    public int Number { get; private set; }

    public Guid ProfileId { get; private set; }

    /// <summary>Normalized company, position, and link (same key the pipeline uses).</summary>
    public string ListingKey { get; private set; }

    public string ProfileName { get; private set; }

    public string CompanyName { get; private set; }

    public string Position { get; private set; }

    public string Link { get; private set; }

    /// <summary>Latest resume link seen for this job.</summary>
    public string ResumeUrl { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public string Code => FormatCode(Number);

    public static string FormatCode(int number) => $"{Prefix}{number:D5}";

    /// <summary>"FX-00123", "fx123", "FX 123", "00123" and "123" all give 123.</summary>
    public static int? ParseCode(string? text)
    {
        var value = (text ?? string.Empty).Trim();
        if (value.StartsWith("FX", StringComparison.OrdinalIgnoreCase))
        {
            value = value[2..].TrimStart('-', ' ', '_', '#');
        }

        return value.Length is > 0 and <= 9 && value.All(char.IsAsciiDigit) && int.TryParse(value, out var number) && number > 0
            ? number
            : null;
    }

    public static JobListingIdentity Create(
        Guid userId,
        int number,
        Guid profileId,
        string listingKey,
        string profileName,
        string companyName,
        string position,
        string link,
        string resumeUrl,
        DateTimeOffset createdAt)
    {
        var identity = new JobListingIdentity
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Number = number,
            ProfileId = profileId,
            ListingKey = Truncate(listingKey, 2048),
            CreatedAt = createdAt
        };
        identity.Refresh(profileName, companyName, position, link, resumeUrl, createdAt);
        return identity;
    }

    /// <summary>Keeps the stored details in step with the sheet. Returns true when something changed.</summary>
    public bool Refresh(string profileName, string companyName, string position, string link, string resumeUrl, DateTimeOffset now)
    {
        var next = (Truncate(profileName, 300), Truncate(companyName, 300), Truncate(position, 300), Truncate(link, 2048), Truncate(resumeUrl, 2048));
        if ((ProfileName, CompanyName, Position, Link, ResumeUrl) == next)
        {
            return false;
        }

        (ProfileName, CompanyName, Position, Link, ResumeUrl) = next;
        UpdatedAt = now;
        return true;
    }

    private static string Truncate(string? value, int max)
    {
        var text = value ?? string.Empty;
        return text.Length > max ? text[..max] : text;
    }
}
