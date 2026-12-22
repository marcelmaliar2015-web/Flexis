using Flexis.Application.JobApplication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Resume;

/// <summary>Runs queued resume generation runs in the background, at most two at a time.</summary>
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
}
