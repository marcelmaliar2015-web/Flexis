namespace Flexis.Domain.JobApplication;

/// <summary>Which rows a temporary Status unlock opens on a profile's main tab.</summary>
public enum ProfileStatusUnlockScope
{
    /// <summary>Every row's Status cell.</summary>
    AllRows = 0,

    /// <summary>Chosen rows, remembered by job (company, position, link) so they follow the job if rows move.</summary>
    Rows = 1,

    /// <summary>Rows whose Added time falls in a range.</summary>
    AddedBetween = 2
}

/// <summary>
/// Opens Status cells on a profile's main tab beyond the 24-hour window, until <see cref="ExpiresAt"/>.
/// The Flexis owner lock adds these rows to its editable Status ranges while the unlock is active.
/// </summary>
public sealed class ProfileStatusUnlock
{
    private ProfileStatusUnlock()
    {
        RowsLabel = string.Empty;
        RowKeysJson = string.Empty;
    }

    public Guid Id { get; private set; }

    public Guid UserId { get; private set; }

    public Guid ProfileId { get; private set; }

    public ProfileStatusUnlockScope Scope { get; private set; }

    /// <summary>What the person typed for <see cref="ProfileStatusUnlockScope.Rows"/>, e.g. "2-40, 55".</summary>
    public string RowsLabel { get; private set; }

    /// <summary>JSON array of listing keys for <see cref="ProfileStatusUnlockScope.Rows"/>.</summary>
    public string RowKeysJson { get; private set; }

    public int RowCount { get; private set; }

    public DateTimeOffset? AddedFrom { get; private set; }

    public DateTimeOffset? AddedTo { get; private set; }

    public DateTimeOffset CreatedAt { get; private set; }

    public DateTimeOffset ExpiresAt { get; private set; }

    /// <summary>When the unlock was last written to the sheet; null while waiting for a busy pipeline update.</summary>
    public DateTimeOffset? AppliedAt { get; private set; }

    /// <summary>When the sheet lock was put back after the unlock ended.</summary>
    public DateTimeOffset? RelockedAt { get; private set; }

    public bool EndedEarly { get; private set; }

    public static ProfileStatusUnlock Create(
        Guid userId,
        Guid profileId,
        ProfileStatusUnlockScope scope,
        string rowsLabel,
        string rowKeysJson,
        int rowCount,
        DateTimeOffset? addedFrom,
        DateTimeOffset? addedTo,
        DateTimeOffset expiresAt)
    {
        return new ProfileStatusUnlock
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            ProfileId = profileId,
            Scope = scope,
            RowsLabel = rowsLabel,
            RowKeysJson = rowKeysJson,
            RowCount = rowCount,
            AddedFrom = addedFrom,
            AddedTo = addedTo,
            CreatedAt = DateTimeOffset.UtcNow,
            ExpiresAt = expiresAt
        };
    }

    public bool IsActive(DateTimeOffset now) => ExpiresAt > now;

    public void MarkApplied(DateTimeOffset at) => AppliedAt = at;

    public void MarkRelocked(DateTimeOffset at) => RelockedAt = at;

    public void EndNow(DateTimeOffset now)
    {
        if (ExpiresAt > now)
        {
            ExpiresAt = now;
            EndedEarly = true;
        }
    }

    public void Extend(DateTimeOffset expiresAt)
    {
        ExpiresAt = expiresAt;
        RelockedAt = null;
        EndedEarly = false;
    }
}
