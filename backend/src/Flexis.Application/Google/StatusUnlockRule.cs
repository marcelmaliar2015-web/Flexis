using Flexis.Domain.JobApplication;

namespace Flexis.Application.Google;

/// <summary>An active temporary Status unlock, as the sheet lock needs it.</summary>
public sealed record StatusUnlockRule(
    ProfileStatusUnlockScope Scope,
    IReadOnlySet<string> RowKeys,
    DateTimeOffset? AddedFrom,
    DateTimeOffset? AddedTo,
    DateTimeOffset ExpiresAt);

/// <summary>Active temporary Status unlocks for a profile workbook. Read fresh on every lock apply.</summary>
public interface IStatusUnlockSource
{
    Task<IReadOnlyList<StatusUnlockRule>> ActiveForSpreadsheetAsync(
        string spreadsheetId,
        CancellationToken cancellationToken);
}

/// <summary>The job identity a Rows unlock remembers: the same key the pipeline uses to spot duplicate rows.</summary>
public static class StatusUnlockKeys
{
    public static string For(JobListingRow listing) => JobApplication.JobFinancialRules.ListingKey(listing);
}
