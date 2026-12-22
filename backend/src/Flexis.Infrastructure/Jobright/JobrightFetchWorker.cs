using Flexis.Application.JobApplication.Jobright;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Jobright;

/// <summary>
/// Runs queued jobright fetches one at a time, and every minute queues fetches whose schedule is due.
/// </summary>
internal sealed class JobrightFetchWorker : BackgroundService
{
    private static readonly TimeSpan ScheduleTick = TimeSpan.FromMinutes(1);

    private readonly JobrightRunRegistry _runs;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<JobrightFetchWorker> _logger;

    public JobrightFetchWorker(JobrightRunRegistry runs, IServiceScopeFactory scopes, ILogger<JobrightFetchWorker> logger)
    {
        _runs = runs;
        _scopes = scopes;
        _logger = logger;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
    {
        return Task.WhenAll(RunQueueAsync(stoppingToken), RunScheduleAsync(stoppingToken));
    }

    private async Task RunQueueAsync(CancellationToken stoppingToken)
    {
        try
        {
            await foreach (var userId in _runs.Queue.ReadAllAsync(stoppingToken))
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<JobrightService>();
                    await service.ExecuteAsync(userId, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "jobright fetch crashed user={UserId}", userId);
                }
                finally
                {
                    _runs.Complete(userId);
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
                    var connections = scope.ServiceProvider.GetRequiredService<IJobrightConnectionRepository>();
                    var now = DateTimeOffset.UtcNow;
                    foreach (var connection in await connections.ListScheduledAsync(stoppingToken))
                    {
                        if (connection.IsDue(now) && _runs.TryQueue(connection.UserId, "schedule"))
                        {
                            _logger.LogInformation("jobright scheduled fetch queued user={UserId}", connection.UserId);
                        }
                    }
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception, "jobright schedule tick failed");
                }

                await Task.Delay(ScheduleTick, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }
}
