namespace Flexis.Application.JobApplication;

public sealed record ProfileStatusUnlockDto(
    Guid Id,
    Guid ProfileId,
    string ProfileTitle,
    string Scope,
    string RowsLabel,
    int RowCount,
    DateTimeOffset? AddedFrom,
    DateTimeOffset? AddedTo,
    DateTimeOffset CreatedAt,
    DateTimeOffset ExpiresAt,
    bool Active,
    bool Applied,
    bool EndedEarly,
    DateTimeOffset? RelockedAt);

public sealed record ProfileStatusUnlocksDto(
    IReadOnlyList<ProfileStatusUnlockDto> Items,
    double MaxHours,
    string? Notice = null);

/// <summary>Scope: "all", "rows" (with Rows like "2-40, 55") or "added" (with AddedFrom/AddedTo).</summary>
public sealed record ProfileStatusUnlockCreateRequest(
    Guid ProfileId,
    string Scope,
    string? Rows,
    DateTimeOffset? AddedFrom,
    DateTimeOffset? AddedTo,
    double Hours);

public sealed record ProfileStatusUnlockExtendRequest(double Hours);
