using Flexis.Application.Automation;
using Flexis.Application.JobApplication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Automation;

/// <summary>Runs queued pipeline automation runs one at a time, and every minute queues schedules that are due.</summary>
internal sealed class PipelineAutomationWorker : BackgroundService
{
    private static readonly TimeSpan ScheduleTick = TimeSpan.FromMinutes(1);

    private readonly AutomationRunRegistry _runs;
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<PipelineAutomationWorker> _logger;

    public PipelineAutomationWorker(
        AutomationRunRegistry runs,
        IServiceScopeFactory scopes,
        ILogger<PipelineAutomationWorker> logger)
    {
        _runs = runs;
        _scopes = scopes;
        _logger = logger;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
    {
        return Task.WhenAll(RunQueueAsync(stoppingToken), RunScheduleAsync(stoppingToken), RunStatusLockAsync(stoppingToken), RunStatusUnlockAsync(stoppingToken));
    }

    private static readonly TimeSpan StatusLockTick = TimeSpan.FromMinutes(10);

    /// <summary>Every 10 minutes, locks profile Status cells whose row passed 24 hours since Added.</summary>
    private async Task RunStatusLockAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromMinutes(2), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<ProfileStatusLockService>();
                    await service.RefreshAllAsync(stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Status lock refresh failed");
                }

                await Task.Delay(StatusLockTick, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    /// <summary>Every minute, writes pending temporary Status unlocks and locks rows again when an unlock ends.</summary>
    private async Task RunStatusUnlockAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<ProfileStatusUnlockService>();
                    await service.SyncSheetsAsync(stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Status unlock sync failed");
                }

                await Task.Delay(TimeSpan.FromMinutes(1), stoppingToken);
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
            await foreach (var userId in _runs.Queue.ReadAllAsync(stoppingToken))
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<PipelineAutomationService>();
                    await service.ExecuteAsync(userId, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception exception)
                {
                    _logger.LogError(exception, "Pipeline automation run crashed user={UserId}", userId);
                    if (_runs.Active(userId) is { } run)
                    {
                        run.Outcome = "failed";
                        run.Message = $"The run stopped unexpectedly: {exception.Message}";
                    }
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
            await Task.Delay(TimeSpan.FromSeconds(45), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                try
                {
                    using var scope = _scopes.CreateScope();
                    var service = scope.ServiceProvider.GetRequiredService<PipelineAutomationService>();
                    var queued = await service.QueueDueAsync(stoppingToken);
                    if (queued > 0)
                    {
                        _logger.LogInformation("Pipeline automation queued {Count} scheduled run(s)", queued);
                    }
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogError(exception, "Pipeline automation schedule tick failed");
                }

                await Task.Delay(ScheduleTick, stoppingToken);
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }
}
