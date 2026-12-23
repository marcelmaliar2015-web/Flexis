using Flexis.Application.Ai;
using Flexis.Application.Auth;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Application.MailCheck;
using Flexis.Application.Users;
using Microsoft.Extensions.DependencyInjection;

namespace Flexis.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<AuthService>();
        services.AddScoped<UserManagementService>();
        services.AddScoped<Flexis.Application.Groups.GroupAccessResolver>();
        services.AddScoped<Flexis.Application.Groups.GroupMembersService>();
        services.AddScoped<Flexis.Application.Groups.GroupRolesService>();
        services.AddScoped<Flexis.Application.Groups.AdministrationService>();
        services.AddScoped<Flexis.Application.Groups.ImpersonationService>();
        services.AddScoped<GoogleConnectionService>();
        services.AddScoped<GoogleAccessTokenService>();
        services.AddSingleton<GoogleAccessTokenRegistry>();
        services.AddSingleton<GoogleClientCooldown>();
        services.AddScoped<JobCatalogService>();
        services.AddScoped<JobPipelineService>();
        services.AddScoped<JobFinancialService>();
        services.AddScoped<JobResumeService>();
        services.AddScoped<AiKeyStore>();
        services.AddScoped<AiApiKeyService>();
        services.AddScoped<AiUsageService>();
        services.AddScoped<AiDailyLimitService>();
        services.AddScoped<JobResumeGenerationService>();
        services.AddSingleton<JobResumeRunRegistry>();
        services.AddScoped<JobResumeRunTracker>();
        services.AddScoped<JobResumeRunRecovery>();
        services.AddSingleton<JobPipelineLocks>();
        services.AddScoped<ProfileStatusLockService>();
        services.AddScoped<ProfileStatusUnlockService>();
        services.AddScoped<JobFinancialInvoiceService>();
        services.AddScoped<JobStatusTrackingService>();
        services.AddScoped<ProfileSinceAddedService>();
        services.AddScoped<JobListingIdentityService>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.FetchStatisticsService>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.FetchCompanyStatisticsService>();
        services.AddScoped<JobApplicationTrackerService>();
        services.AddScoped<Flexis.Application.MailCheck.MailJobDetailsService>();
        services.AddScoped<Flexis.Application.MailCheck.MailBodyReader>();
        services.AddScoped<Flexis.Application.Calendar.CalendarSettingsService>();
        services.AddScoped<Flexis.Application.Calendar.CalendarActivityService>();
        services.AddScoped<Flexis.Application.Dashboard.DashboardSummaryService>();
        services.AddScoped<Flexis.Application.MailCheck.InterviewMailService>();
        services.AddScoped<JobInterviewService>();
        services.AddScoped<Flexis.Application.Notifications.NotificationService>();
        services.AddScoped<Flexis.Application.Desktop.DesktopService>();
        services.AddSingleton<Flexis.Application.Automation.AutomationRunRegistry>();
        services.AddScoped<Flexis.Application.Automation.PipelineAutomationService>();
        services.AddSingleton<Flexis.Application.JobApplication.Fetch.FetchRunRegistry>();
        services.AddScoped<Flexis.Application.JobApplication.Jobright.JobrightAccountService>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.Engines.JobrightEngine>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.Engines.HimalayasEngine>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.BoardLookupService>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.JobFetchService>();
        services.AddScoped<JobListingProjectionService>();
        services.AddScoped<JobListingSearchService>();
        services.AddScoped<JobApplicationLogService>();
        services.AddScoped<JobApplicationActivity>();
        services.AddScoped<GoogleDriveLayoutService>();
        services.AddSingleton<MailCheckRunProgressStore>();
        services.AddSingleton<MailCheckRunCoordinator>();
        services.AddScoped<MailCheckService>();
        services.AddScoped<MailCheckInsightsService>();
        services.AddScoped<MailMessageActionService>();
        services.AddScoped<MailCheckActionLogService>();
        services.AddScoped<MailCheckUsageService>();
        services.AddScoped<MailConnectionService>();
        services.AddScoped<MailAccessTokenService>();
        Flexis.Application.Assistant.AssistantServiceCollectionExtensions.AddAssistant(services);
        return services;
    }
}
