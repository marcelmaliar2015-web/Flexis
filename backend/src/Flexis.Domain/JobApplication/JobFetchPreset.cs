namespace Flexis.Domain.JobApplication;

/// <summary>
/// A named, reusable search preset (filter package) that fetch feeds apply to every job they read:
/// age window, remote and location rules, language, title/JD words, visa and clearance rules, one job per
/// company and fetch history. Settings are stored as JSON and owned by the application layer.
/// </summary>
public sealed class JobFetchPreset
{
    public const int MaxNameLength = 100;
    public const int MaxDescriptionLength = 500;

    private JobFetchPreset()
    {
        Name = string.Empty;
        Description = string.Empty;
        FiltersJson = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public string Name { get; private set; }

    public string Description { get; private set; }

    public string FiltersJson { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset UpdatedAt { get; private set; }

    public static JobFetchPreset Create(Guid userId, string name, string description, string filtersJson)
    {
        var now = DateTimeOffset.UtcNow;
        return new JobFetchPreset
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Name = name,
            Description = description,
            FiltersJson = filtersJson,
            CreatedAt = now,
            UpdatedAt = now
        };
    }

    public void Update(string name, string description, string filtersJson)
    {
        Name = name;
        Description = description;
        FiltersJson = filtersJson;
        UpdatedAt = DateTimeOffset.UtcNow;
    }
}
