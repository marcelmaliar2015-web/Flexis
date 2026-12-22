using Flexis.Application.JobApplication;

namespace Flexis.Application.Assistant;

/// <summary>Filters applied on top of the smart query (chips in the UI, arguments of the search_jobs tool).</summary>
public sealed record AssistantSearchFilters(
    string? Profile = null,
    string? Status = null,
    string? Source = null,
    DateTimeOffset? AddedAfter = null,
    DateTimeOffset? AddedBefore = null);

/// <param name="Records">The jobs behind <paramref name="Hits"/>, same order.</param>
public sealed record AssistantSearchOutcome(IReadOnlyList<AssistantJobHitDto> Hits, IReadOnlyList<AssistantJobRecord> Records, int Total);

/// <summary>
/// Ranks the group's jobs for a parsed query with the same scorer as Job Application → Search
/// (<see cref="JobListingSearchRanker"/>). Free text scores company, position and JD separately and keeps the best,
/// so "stripe" finds Stripe without having to match the JD too.
/// </summary>
public static class AssistantJobSearch
{
    public const int DefaultLimit = 30;
    public const int MaxLimit = 50;

    // JD hits rank below company/position hits of the same strength and must be clear matches.
    private const double JdWeight = 0.85;
    private const double JdMinScore = 60;

    public static AssistantSearchOutcome Search(
        AssistantJobSnapshot snapshot,
        AssistantParsedQuery query,
        AssistantSearchFilters filters,
        int limit)
    {
        limit = Math.Clamp(limit, 1, MaxLimit);
        var profile = Normalize(query.Profile ?? filters.Profile);
        var status = Normalize(query.Status ?? filters.Status);
        var source = AssistantQueryParser.NormalizeSource(query.Source ?? filters.Source);

        var scored = new List<(AssistantJobRecord Job, double Score)>();
        foreach (var job in snapshot.Jobs)
        {
            if (profile is not null && !string.Equals(job.ProfileName.Trim(), profile, StringComparison.OrdinalIgnoreCase))
            {
                continue;
            }

            if (status is not null && !StatusMatches(job.Status, status))
            {
                continue;
            }

            if (source is not null && job.SourceKind != source && !(source == "profile" && job.SourceKind == "id-record"))
            {
                continue;
            }

            if (filters.AddedAfter is { } after && (job.AddedAt is null || job.AddedAt < after))
            {
                continue;
            }

            if (filters.AddedBefore is { } before && (job.AddedAt is null || job.AddedAt >= before))
            {
                continue;
            }

            // id-record rows only answer ID searches (they duplicate a row that left the sheets).
            if (job.SourceKind == "id-record" && query.IdNumber is null)
            {
                continue;
            }

            var score = Score(job, query);
            if (score is not null)
            {
                scored.Add((job, score.Value));
            }
        }

        var ordered = scored
            .OrderByDescending(item => item.Score)
            .ThenByDescending(item => item.Job.StatusChangedAt ?? item.Job.AddedAt ?? DateTimeOffset.MinValue)
            .ThenBy(item => item.Job.CompanyName, StringComparer.OrdinalIgnoreCase)
            .ThenBy(item => item.Job.Position, StringComparer.OrdinalIgnoreCase)
            .ToList();
        var top = ordered.Take(limit).ToList();
        var hits = top.Select((item, index) => ToHit(item.Job, index + 1, item.Score)).ToList();
        return new AssistantSearchOutcome(hits, top.Select(item => item.Job).ToList(), ordered.Count);
    }

    public static AssistantJobHitDto ToHit(AssistantJobRecord job, int rank, double score) => new(
        rank,
        Math.Round(score, 1),
        job.ProfileName,
        job.CompanyName,
        job.Position,
        job.Link,
        job.Jd,
        job.Download,
        job.Status,
        job.Issue,
        job.Source,
        job.SpreadsheetUrl,
        job.ProfileId,
        job.ListingId,
        job.ResumeUrl,
        job.AddedAt,
        job.StatusChangedAt);

    private static double? Score(AssistantJobRecord job, AssistantParsedQuery query)
    {
        if (query.IdNumber is { } id && job.IdNumber != id)
        {
            return null;
        }

        double? best = query.IdNumber is null ? null : 100;
        if (query.Link is { } link)
        {
            var linkScore = Ranker(job, link: link);
            if (linkScore is null)
            {
                return null;
            }

            best = linkScore;
        }

        if (query.Company is not null || query.Position is not null)
        {
            var fieldScore = Ranker(job, company: query.Company, position: query.Position);
            if (fieldScore is null)
            {
                return null;
            }

            best = best is null ? fieldScore : Math.Min(best.Value, fieldScore.Value);
        }

        if (query.Text is { } text)
        {
            var textScore = FreeText(job, text);
            if (textScore is null)
            {
                return null;
            }

            best = best is null ? textScore : (best.Value + textScore.Value) / 2;
        }

        return best ?? 100;
    }

    private static double? FreeText(AssistantJobRecord job, string text)
    {
        var company = Ranker(job, company: text) ?? 0;
        var position = Ranker(job, position: text) ?? 0;
        // "stripe backend" against "Stripe" + "Senior Backend Engineer".
        var both = JobListingSearchRanker.Score(
            string.Empty, string.Empty, $"{job.CompanyName} {job.Position}", string.Empty, string.Empty, string.Empty,
            null, null, text, null, null, null) ?? 0;
        var jd = (Ranker(job, jd: text) ?? 0) * JdWeight;
        if (jd < JdMinScore)
        {
            jd = 0;
        }

        var best = Math.Max(Math.Max(company, position), Math.Max(both, jd));
        return best > 0 ? best : null;
    }

    private static double? Ranker(
        AssistantJobRecord job,
        string? company = null,
        string? position = null,
        string? link = null,
        string? jd = null)
    {
        return JobListingSearchRanker.Score(
            job.ProfileName,
            job.CompanyName,
            job.Position,
            job.Link,
            job.Jd,
            job.Status,
            null,
            company,
            position,
            link,
            jd,
            null);
    }

    private static bool StatusMatches(string value, string wanted)
    {
        var status = value.Trim();
        return wanted.Equals("none", StringComparison.OrdinalIgnoreCase)
            ? status.Length == 0
            : status.Equals(wanted, StringComparison.OrdinalIgnoreCase);
    }

    private static string? Normalize(string? value)
    {
        var trimmed = value?.Trim() ?? string.Empty;
        return trimmed.Length == 0 ? null : trimmed;
    }
}
