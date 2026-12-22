using Flexis.Application.JobApplication;
using Flexis.Application.MailCheck;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Automation;

/// <summary>
/// Keeps the Applications tab current: every 5 minutes records profile Status changes (for "Marked Applied" times),
/// and every 2 minutes reads company / role from new "applied" mails (a backlog in one go) with the Mail Check AI key.
/// </summary>
internal sealed class ApplicationTrackingWorker : BackgroundService
{
    private static readonly TimeSpan StatusTick = TimeSpan.FromMinutes(5);
    private static readonly TimeSpan MailTick = TimeSpan.FromMinutes(2);
    private const int MailsPerTick = 25;

    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<ApplicationTrackingWorker> _logger;

    public ApplicationTrackingWorker(IServiceScopeFactory scopes, ILogger<ApplicationTrackingWorker> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    protected override Task ExecuteAsync(CancellationToken stoppingToken)
    {
        return Task.WhenAll(RunStatusAsync(stoppingToken), RunMailAsync(stoppingToken));
    }

    private async Task RunStatusAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(45), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                IReadOnlyList<Guid> users;
                using (var scope = _scopes.CreateScope())
                {
                    var catalog = scope.ServiceProvider.GetRequiredService<IJobCatalogRepository>();
                    users = (await catalog.ListAllAsync(JobCatalogKind.Profile, stoppingToken))
                        .Where(item => !string.IsNullOrWhiteSpace(item.SpreadsheetId))
                        .Select(item => item.UserId)
                        .Distinct()
                        .ToArray();
                }

                foreach (var userId in users)
                {
                    try
                    {
                        using var scope = _scopes.CreateScope();
                        await scope.ServiceProvider.GetRequiredService<JobStatusTrackingService>().TrackAsync(userId, stoppingToken);
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogWarning(exception, "Status tracking failed user={UserId}", userId);
                        continue;
                    }

                    try
                    {
                        using var scope = _scopes.CreateScope();
                        await scope.ServiceProvider.GetRequiredService<ProfileAppliedTimingService>().SyncAsync(userId, stoppingToken);
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogWarning(exception, "Applied after posting update failed user={UserId}", userId);
                    }

                    try
                    {
                        using var scope = _scopes.CreateScope();
                        await scope.ServiceProvider.GetRequiredService<JobListingIdentityService>().SyncAsync(userId, stoppingToken);
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogWarning(exception, "Job ID update failed user={UserId}", userId);
                    }
                }

                await Task.Delay(StatusTick, stoppingToken);
            }
        }
        catch (OperationCanceledException)
        {
        }
    }

    private async Task RunMailAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
            while (!stoppingToken.IsCancellationRequested)
            {
                IReadOnlyList<Guid> users;
                using (var scope = _scopes.CreateScope())
                {
                    users = await scope.ServiceProvider.GetRequiredService<MailJobDetailsService>().ListUsersWithPendingAsync(stoppingToken);
                }

                foreach (var userId in users)
                {
                    try
                    {
                        // Keep going while full batches come back, so a backlog is read in one go, not 25 per tick.
                        int done;
                        do
                        {
                            using var scope = _scopes.CreateScope();
                            done = await scope.ServiceProvider.GetRequiredService<MailJobDetailsService>()
                                .ExtractPendingAsync(userId, MailsPerTick, stoppingToken);
                            if (done > 0)
                            {
                                _logger.LogInformation("Applied mail details read user={UserId} count={Count}", userId, done);
                            }
                        }
                        while (done == MailsPerTick && !stoppingToken.IsCancellationRequested);
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogWarning(exception, "Applied mail details failed user={UserId}", userId);
                    }
                }

                // "scheduled" mails → interview suggestions on Job Application → Interviews.
                IReadOnlyList<Guid> interviewUsers;
                using (var scope = _scopes.CreateScope())
                {
                    interviewUsers = (await scope.ServiceProvider.GetRequiredService<IJobCatalogRepository>()
                            .ListAllAsync(JobCatalogKind.Profile, stoppingToken))
                        .Select(item => item.UserId)
                        .Distinct()
                        .ToArray();
                }

                foreach (var userId in interviewUsers)
                {
                    try
                    {
                        using var scope = _scopes.CreateScope();
                        var read = await scope.ServiceProvider.GetRequiredService<Flexis.Application.MailCheck.InterviewMailService>()
                            .ProcessAsync(userId, MailsPerTick, stoppingToken);
                        if (read > 0)
                        {
                            _logger.LogInformation("Interview mails read user={UserId} count={Count}", userId, read);
                        }

                        var duplicates = await scope.ServiceProvider.GetRequiredService<Flexis.Application.JobApplication.JobInterviewService>()
                            .DedupAsync(userId, stoppingToken);
                        if (duplicates > 0)
                        {
                            _logger.LogInformation("Interview duplicates removed user={UserId} count={Count}", userId, duplicates);
                        }
                    }
                    catch (Exception exception) when (exception is not OperationCanceledException)
                    {
                        _logger.LogWarning(exception, "Interview mail suggestions failed user={UserId}", userId);
                    }
                }

                await Task.Delay(MailTick, stoppingToken);
            }
        }
        catch (OperationCanceledException)
        {
        }
    }
}
