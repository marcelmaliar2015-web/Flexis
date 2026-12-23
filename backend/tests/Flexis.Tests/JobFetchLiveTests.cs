using Flexis.Application.JobApplication.Fetch;
using Flexis.Infrastructure.JobBoards;
using Xunit;
using Xunit.Abstractions;

namespace Flexis.Tests;

/// <summary>Reads the real public APIs (no writes). Runs only with FLEXIS_LIVE_FETCH=1.</summary>
public sealed class JobFetchLiveTests(ITestOutputHelper output)
{
    private static bool Live => Environment.GetEnvironmentVariable("FLEXIS_LIVE_FETCH") == "1";

    [Fact]
    public async Task Providers_answer_and_presets_filter_them()
    {
        if (!Live)
        {
            return;
        }

        var now = DateTimeOffset.UtcNow;
        var us = new FetchJobFilter(FetchPresetDefaults.UnitedStates, now);
        var latam = new FetchJobFilter(FetchPresetDefaults.LatinAmerica, now);

        var himalayas = new HimalayasClient(new HttpClient());
        var jobs = new List<FetchedJob>();
        string? cursor = null;
        for (var page = 0; page < 5; page++)
        {
            var result = await himalayas.BrowseAsync(cursor, CancellationToken.None);
            jobs.AddRange(result.Jobs);
            cursor = result.NextCursor;
            await Task.Delay(1000);
        }

        Report("himalayas browse", jobs, us, latam);
        var search = await himalayas.SearchAsync("software engineer", 1, CancellationToken.None);
        Report("himalayas search", search.Jobs, us, latam);
        Assert.NotEmpty(jobs);

        var greenhouse = new GreenhouseClient(new HttpClient());
        var gh = await greenhouse.ListAsync("gitlab", "GitLab", CancellationToken.None);
        var detailed = new List<FetchedJob>();
        foreach (var job in gh.Where(job => us.Check(job, light: true) is null || latam.Check(job, light: true) is null).Take(8))
        {
            detailed.Add(await greenhouse.CompleteAsync("gitlab", job, CancellationToken.None));
        }

        Report("greenhouse gitlab (light)", gh, us, latam, light: true);
        Report("greenhouse gitlab (detailed survivors)", detailed, us, latam);
        Assert.NotEmpty(gh);

        var lever = await new LeverClient(new HttpClient()).ListAsync("palantir", "Palantir", CancellationToken.None);
        Report("lever palantir", lever, us, latam);
        var ashby = await new AshbyClient(new HttpClient()).ListAsync("ramp", "Ramp", CancellationToken.None);
        Report("ashby ramp", ashby, us, latam);
        Assert.NotEmpty(ashby);

        await Assert.ThrowsAsync<JobBoardException>(() => greenhouse.ListAsync("no-such-board-flexis-test", "", CancellationToken.None));
    }

    private void Report(string name, IReadOnlyCollection<FetchedJob> jobs, FetchJobFilter us, FetchJobFilter latam, bool light = false)
    {
        string Line(FetchJobFilter filter)
        {
            var reasons = jobs.Select(job => filter.Check(job, light)).ToArray();
            var pass = reasons.Count(reason => reason is null);
            var top = reasons.Where(reason => reason is not null).GroupBy(reason => reason!.Value)
                .OrderByDescending(group => group.Count()).Take(4).Select(group => $"{FetchJobFilter.Label(group.Key)} {group.Count()}");
            return $"pass {pass}; {string.Join(", ", top)}";
        }

        output.WriteLine($"{name}: {jobs.Count} jobs, remote {jobs.Count(job => job.Facts.IsRemote)}, dated {jobs.Count(job => job.Facts.PublishedAt is not null)}");
        output.WriteLine($"  US:    {Line(us)}");
        output.WriteLine($"  LATAM: {Line(latam)}");
        foreach (var job in jobs.Where(job => latam.Check(job, light) is null).Take(3))
        {
            output.WriteLine($"  LATAM sample: {job.Company} | {job.Position} | {job.Facts.Location?.Text}");
        }
    }
}
