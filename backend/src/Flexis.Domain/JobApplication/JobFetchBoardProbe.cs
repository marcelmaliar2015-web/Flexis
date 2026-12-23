namespace Flexis.Domain.JobApplication;

/// <summary>
/// A company Flexis looked up on Greenhouse, Lever and Ashby (by its Himalayas name), so it is not looked up again
/// on every run. Misses are retried after a while.
/// </summary>
public sealed class JobFetchBoardProbe
{
    public const int MaxKeyLength = 200;

    private JobFetchBoardProbe()
    {
        Key = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    /// <summary>The company slug that was tried as a board token.</summary>
    public string Key { get; private set; }

    public bool Found { get; private set; }

    public DateTimeOffset CheckedAt { get; private set; }

    public static JobFetchBoardProbe Create(Guid userId, string key, bool found, DateTimeOffset at) => new()
    {
        Id = Guid.NewGuid(),
        UserId = userId,
        Key = key.Length > MaxKeyLength ? key[..MaxKeyLength] : key,
        Found = found,
        CheckedAt = at,
    };

    public void Record(bool found, DateTimeOffset at)
    {
        Found = found;
        CheckedAt = at;
    }
}
