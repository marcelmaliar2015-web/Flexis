namespace Flexis.Application.JobApplication;

public sealed record JobCatalogItemDto(
    Guid Id,
    string Title,
    DateTimeOffset CreatedAt,
    string Url,
    string SpreadsheetId);

public sealed record JobCatalogWriteRequest(string Title);

/// <summary>
/// A source location tab. Rows, LastAdded and AddedColumn are filled only on the Source tab list,
/// where Flexis also stamps blank Added cells; elsewhere they stay null.
/// </summary>
public sealed record SourceLocationDto(
    int SheetId,
    string Name,
    int? Rows = null,
    string? LastAdded = null,
    bool? AddedColumn = null);

public sealed record SourceLocationWriteRequest(string Name);

public sealed record ProfileInfoDto(
    string Name,
    string Address,
    string Mail,
    string Password,
    string LinkedIn,
    string Phone,
    string Sex,
    string TargetRateMonthly,
    string Race,
    string VeteranStatus);

public sealed record ProfileBannedCompanyDto(Guid Id, string CompanyName, DateTimeOffset CreatedAt);

public sealed record ProfileBannedCompanyWriteRequest(string CompanyName);

public sealed record ProfileBannedMatchDto(
    string CompanyName,
    string Position,
    string Link,
    string MatchedBan);

public sealed record ProfileBannedMatchesDto(IReadOnlyList<ProfileBannedMatchDto> Matches);

public sealed record ProfileInfoWriteRequest(
    string? Name,
    string? Address,
    string? Mail,
    string? Password,
    string? LinkedIn,
    string? Phone,
    string? Sex,
    string? TargetRateMonthly,
    string? Race,
    string? VeteranStatus);
