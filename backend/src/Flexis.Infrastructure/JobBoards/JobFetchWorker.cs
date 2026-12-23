using Flexis.Application.JobApplication.Fetch;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.JobBoards;

/// <summary>Runs queued feed runs one at a time, and every minute queues feeds whose schedule is due.</summary>
internal sealed class JobFetchWorker : BackgroundService
{
    private static readonly TimeSpan ScheduleTick = TimeSpan.FromMinutes(1);

    private readonly FetchRunRegistry _runs;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<JobFetchWorker> _logger;

    public JobFetchWorker(FetchRunRegistry runs, IServiceScopeFactory scopes, ILogger<JobFetchWorker> logger)
    {
        _runs = runs;
        _scopes = scopes;
        _logger = logger;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken) =>
        Task.WhenAll(RunQueueAsync(stoppingToken), RunScheduleAsync(stoppingToken), RunLookupsAsync(stoppingToken));

    /// <summary>Works through the company lookup queue (one company at a time, a short pause between).</summary>
    private async Task RunLookupsAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(45), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                var worked = false;
                try
                {
                    using var scope = _scopes.CreateScope();
                    var lookups = scope.ServiceProvider.GetRequiredService<BoardLookupService>();
                    worked = await lookups.ProcessNextAsync(stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Company lookup failed");
                }

                await Task.Delay(worked ? TimeSpan.FromSeconds(1) : TimeSpan.FromSeconds(30), stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    private async Task RunQueueAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var request in _runs.Queue.ReadAllAsync(stoppingToken))
            {
                try
                {
                    if (!_runs.TryStart(request))
                    {
                        continue; // Stopped while it was waiting in the queue.
                    }

                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<JobFetchService>();
                    await service.ExecuteAsync(request, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Job fetch crashed feed={FeedId}", request.FeedId);
                }
                finally
                {
                    _runs.Complete(request);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    private async Task RunScheduleAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<JobFetchService>();
                    var queued = await service.QueueDueAsync(DateTimeOffset.UtcNow, stoppingToken);
                    if (queued > 0)
                    {
                        _logger.LogInformation("Job fetch: {Count} scheduled feed run(s) queued", queued);
                    }
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception, "Job fetch schedule tick failed");
                }

                await Task.Delay(ScheduleTick, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }
}
