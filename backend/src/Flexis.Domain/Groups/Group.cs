namespace Flexis.Domain.Groups;

/// <summary>
/// A tenant (ADR 061). Every piece of work data (sheets, connections, AI keys, pipeline, mail check, usage, logs...)
/// belongs to a group and is shared by its members. Data tables keep their historical <c>UserId</c> column, which now
/// holds the owning group's id (a foreign key to <c>groups</c>).
/// </summary>
public sealed class Group
{
    /// <summary>The group every Super Admin belongs to; created by the ADR 061 migration and the seeder.</summary>
    public const string FlexisSlug = "flexis";

    public const string FlexisName = "Flexis";

    private Group()
    {
        Name = string.Empty;
        Slug = string.Empty;
        TimeZoneId = string.Empty;
    }

    public Guid Id { get; private set; }

    public string Name { get; private set; }

    /// <summary>Unique, lower case, url friendly.</summary>
    public string Slug { get; private set; }

    /// <summary>Time zone for schedules and daily limits (was the owner's user time zone before groups).</summary>
    public string TimeZoneId { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public bool IsFlexis => Slug == FlexisSlug;

    public static Group Create(string name, string slug, string timeZoneId, Guid? id = null)
    {
        return new Group
        {
            Id = id ?? Guid.NewGuid(),
            Name = name,
            Slug = slug,
            TimeZoneId = timeZoneId,
            CreatedAt = DateTimeOffset.UtcNow
        };
    }

    public void Rename(string name, string slug)
    {
        Name = name;
        Slug = slug;
    }

    public void SetTimeZoneId(string timeZoneId)
    {
        TimeZoneId = timeZoneId;
    }
}
