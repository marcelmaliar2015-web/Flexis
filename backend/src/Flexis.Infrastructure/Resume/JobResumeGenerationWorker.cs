using Flexis.Application.JobApplication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Resume;

/// <summary>
/// Runs queued resume generation runs in the background, at most two at a time. On start it first resumes the stored
/// runs a restart interrupted (<see cref="JobResumeRunRecovery"/>) and prunes finished runs older than 7 days.
/// </summary>
internal sealed class JobResumeGenerationWorker : BackgroundService
{
    private const int MaxConcurrentRuns = 2;

    private readonly JobResumeRunRegistry _runs;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<JobResumeGenerationWorker> _logger;

    public JobResumeGenerationWorker(
        JobResumeRunRegistry runs,
        IServiceScopeFactory scopes,
        ILogger<JobResumeGenerationWorker> logger)
    {
        _runs = runs;
        _scopes = scopes;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await RecoverAsync(stoppingToken);
        using var slots = new SemaphoreSlim(MaxConcurrentRuns);
        var running = new List<Task>();
        try
        {
            await foreach (var runId in _runs.Queue.ReadAllAsync(stoppingToken))
            {
                await slots.WaitAsync(stoppingToken);
                running.RemoveAll(task => task.IsCompleted);
                running.Add(Task.Run(async () =>
                {
                    try
                    {
                        using var scope = _scopes.CreateScope();
                        var service = scope.ServiceProvider.GetRequiredService<JobResumeGenerationService>();
                        await service.ExecuteAsync(runId, stoppingToken);
                        if (!stoppingToken.IsCancellationRequested)
                        {
                            await scope.ServiceProvider.GetRequiredService<JobResumeRunTracker>().PruneAsync(CancellationToken.None);
                        }
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogError(exception, "Resume generation run crashed run={RunId}", runId);
                    }
                    finally
                    {
                        slots.Release();
                    }
                }, CancellationToken.None));
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }

        await Task.WhenAll(running);
    }

    private async Task RecoverAsync(CancellationToken stoppingToken)
    {
        try
        {
            using var scope = _scopes.CreateScope();
            var resumed = await scope.ServiceProvider.GetRequiredService<JobResumeRunRecovery>().RecoverAsync(stoppingToken);
            var pruned = await scope.ServiceProvider.GetRequiredService<JobResumeRunTracker>().PruneAsync(stoppingToken);
            _logger.LogInformation("Resume generation recovery: resumed={Resumed} pruned={Pruned}", resumed.Count, pruned);
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            // Never keep the worker from starting; the runs stay stored and resume on the next start.
            _logger.LogError(exception, "Resume generation recovery failed");
        }
    }
}
