using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Domain.JobApplication;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Flexis.Infrastructure.Automation;

/// <summary>
/// Once at startup, brings every profile main tab up to the current column layout (Salary range, Added), so
/// writers that go by column position never meet an old tab. Pipeline runs do the same check each time.
/// </summary>
internal sealed class ProfileSheetLayoutWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<ProfileSheetLayoutWorker> _logger;

    public ProfileSheetLayoutWorker(IServiceScopeFactory scopes, ILogger<ProfileSheetLayoutWorker> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        try
        {
            await Task.Delay(TimeSpan.FromSeconds(5), stoppingToken);
            using var scope = _scopes.CreateScope();
            var items = scope.ServiceProvider.GetRequiredService<IJobCatalogRepository>();
            var tokens = scope.ServiceProvider.GetRequiredService<GoogleAccessTokenService>();
            var sheets = scope.ServiceProvider.GetRequiredService<IGoogleSheetsWorkspace>();
            var profiles = await items.ListAllAsync(JobCatalogKind.Profile, stoppingToken);
            foreach (var profile in profiles.Where(item => !string.IsNullOrWhiteSpace(item.SpreadsheetId)))
            {
                try
                {
                    var access = await tokens.GetSheetAccessAsync(profile.UserId, stoppingToken);
                    var tabs = await sheets.ListSheetsAsync(access.AccessToken, profile.SpreadsheetId!, stoppingToken);
                    var mainName = JobSheetNames.ProfileMainTab(profile.Title);
                    if (tabs.All(tab => !string.Equals(tab.Name, mainName, StringComparison.Ordinal)))
                    {
                        continue;
                    }

                    await sheets.EnsureProfileAddedColumnAsync(access.AccessToken, profile.SpreadsheetId!, mainName, stoppingToken);
                    _logger.LogInformation("Profile sheet layout checked profile={ProfileId}", profile.Id);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    _logger.LogWarning(exception, "Profile sheet layout update failed profile={ProfileId}", profile.Id);
                }
            }
        }
        catch (OperationCanceledException)
        {
        }
    }
}
