namespace Flexis.Domain.JobApplication;

/// <summary>
/// A company queued for (or done with) a lookup on Greenhouse, Lever and Ashby. Feed runs queue the companies of
/// fetched jobs; a background worker works through the queue. Misses are retried after a while.
/// </summary>
public sealed class JobFetchBoardProbe
{
    public const int MaxKeyLength = 200;

    private JobFetchBoardProbe()
    {
        Key = string.Empty;
        Source = string.Empty;
        Company = string.Empty;
        BoardProvider = string.Empty;
        BoardToken = string.Empty;
    }

    /// <summary>Engine whose jobs led to the lookup: "himalayas" or "jobright".</summary>
    public string Source { get; private set; }

    public string Company { get; private set; }

    /// <summary>The board found ("" when none).</summary>
    public string BoardProvider { get; private set; }

    public string BoardToken { get; private set; }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    /// <summary>The company key (normalized name), one per company.</summary>
    public string Key { get; private set; }

    public bool Found { get; private set; }

    public DateTimeOffset QueuedAt { get; private set; }

    /// <summary>Null while waiting in the queue.</summary>
    public DateTimeOffset? CheckedAt { get; private set; }

    /// <summary>Board tokens to try, comma-separated (e.g. the Himalayas slug, "acmecorp", "acme-corp").</summary>
    public string Candidates { get; private set; } = string.Empty;

    /// <summary>Some of the company's job titles (newline-separated): a board counts only if one of them is open there.</summary>
    public string Titles { get; private set; } = string.Empty;

    public bool Pending => CheckedAt is null;

    public static JobFetchBoardProbe Create(Guid userId, string key, string source, string company, DateTimeOffset at) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Key = key.Length > MaxKeyLength ? key[..MaxKeyLength] : key,
        Source = source,
        Company = company.Length > 300 ? company[..300] : company,
        QueuedAt = at,
    };

    /// <summary>(Re)queues the lookup with what is known about the company now.</summary>
    public void Queue(string source, IEnumerable<string> candidates, IEnumerable<string> titles, DateTimeOffset at)
    {
        Source = source;
        Candidates = Join(",", candidates, 600);
        Titles = Join("\n", titles, 2000);
        QueuedAt = at;
        CheckedAt = null;
        Found = false;
        BoardProvider = string.Empty;
        BoardToken = string.Empty;
    }

    private static string Join(string separator, IEnumerable<string> values, int max)
    {
        var text = string.Join(separator, values.Where(value => value.Length > 0).Distinct());
        return text.Length > max ? text[..max] : text;
    }

    public void Record((string Provider, string Token)? board, DateTimeOffset at)
    {
        Found = board is not null;
        BoardProvider = board?.Provider ?? string.Empty;
        BoardToken = board?.Token ?? string.Empty;
        CheckedAt = at;
    }
}
