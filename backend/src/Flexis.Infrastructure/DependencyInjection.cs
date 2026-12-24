using Flexis.Application.Ai;
using Flexis.Application.Auth;
using Flexis.Application.Diagnostics;
using Flexis.Application.Google;
using Flexis.Application.JobApplication;
using Flexis.Application.MailCheck;
using Flexis.Application.Microsoft;
using Flexis.Application.Users;
using Flexis.Infrastructure.Diagnostics;
using Flexis.Infrastructure.Google;
using Flexis.Infrastructure.MailCheck;
using Flexis.Infrastructure.Microsoft;
using Flexis.Infrastructure.Claude;
using Flexis.Infrastructure.OpenAi;
using Flexis.Infrastructure.Resume;
using Flexis.Infrastructure.Persistence.Mongo;
using Flexis.Infrastructure.Persistence.Postgres;
using Flexis.Infrastructure.Persistence.Postgres.Google;
using Flexis.Infrastructure.Persistence.Postgres.JobApplication;
using Flexis.Infrastructure.Persistence.Postgres.MailCheck;
using Flexis.Infrastructure.Persistence.Postgres.Microsoft;
using Flexis.Infrastructure.Persistence.Postgres.Users;
using Flexis.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using MongoDB.Driver;

namespace Flexis.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var postgresConnectionString = configuration.GetConnectionString("Postgres")
            ?? throw new InvalidOperationException("Connection string 'Postgres' is not configured.");

        services.AddDbContext<FlexisDbContext>(options =>
            options.UseNpgsql(postgresConnectionString));

        services.AddOptions<MongoSettings>()
            .Bind(configuration.GetSection(MongoSettings.SectionName))
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.ConnectionString), "Mongo:ConnectionString is required.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.Database), "Mongo:Database is required.")
            .ValidateOnStart();

        services.AddOptions<JwtSettings>()
            .Bind(configuration.GetSection(JwtSettings.SectionName))
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.Issuer), "Jwt:Issuer is required.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.Audience), "Jwt:Audience is required.")
            .Validate(settings => !string.IsNullOrWhiteSpace(settings.SigningKey) && settings.SigningKey.Length >= 32, "Jwt:SigningKey must be at least 32 characters.")
            .Validate(settings => settings.AccessTokenMinutes > 0, "Jwt:AccessTokenMinutes must be positive.")
            .ValidateOnStart();

        services.AddOptions<AuthSeedSettings>()
            .Bind(configuration.GetSection(AuthSeedSettings.SectionName));

        services.AddOptions<GoogleOAuthSettings>()
            .Bind(configuration.GetSection(GoogleOAuthSettings.SectionName))
            .Validate(
                settings => !string.IsNullOrWhiteSpace(settings.TokenProtectionKey) && settings.TokenProtectionKey.Length >= 32,
                "Google:TokenProtectionKey must be at least 32 characters.")
            .ValidateOnStart();

        services.AddOptions<MicrosoftOAuthSettings>()
            .Bind(configuration.GetSection(MicrosoftOAuthSettings.SectionName));

        services.AddOptions<FrontendOriginSettings>()
            .Bind(configuration.GetSection(FrontendOriginSettings.SectionName))
            .Validate(settings => settings.Origins is { Length: > 0 }, "Frontend:Origins is required.")
            .ValidateOnStart();

        services.AddMemoryCache();
        services.AddHttpClient<IGoogleOAuthGateway, GoogleOAuthClient>();
        services.AddHttpClient<IMicrosoftOAuthGateway, MicrosoftOAuthClient>()
            .ConfigurePrimaryHttpMessageHandler(CreateProxyHttpHandler);
        services.AddTransient<GoogleSheetsQuotaFallbackHandler>();
        services.AddTransient<GoogleTokenExpiryRetryHandler>();
        services.AddTransient<GoogleTransientRetryHandler>();
        services.AddHttpClient<IGoogleSheetsWorkspace, GoogleSheetsClient>()
            .AddHttpMessageHandler<GoogleTransientRetryHandler>()
            .AddHttpMessageHandler<GoogleTokenExpiryRetryHandler>()
            .AddHttpMessageHandler<GoogleSheetsQuotaFallbackHandler>();
        services.AddHttpClient<IGoogleDriveGateway, GoogleDriveClient>()
            .AddHttpMessageHandler<GoogleTransientRetryHandler>()
            .AddHttpMessageHandler<GoogleTokenExpiryRetryHandler>();
        services.AddHttpClient<GmailMailboxClient>()
            .AddHttpMessageHandler<GoogleTransientRetryHandler>();
        services.AddHttpClient<OutlookMailboxClient>()
            .ConfigurePrimaryHttpMessageHandler(CreateProxyHttpHandler);
        services.AddScoped<IMailMailboxGateway, MailMailboxGateway>();
        services.AddSingleton<Flexis.Application.Resume.IResumePdfRenderer, QuestResumePdfRenderer>();
        services.AddHttpClient<OpenAiClient>();
        services.AddHttpClient<ClaudeClient>();
        services.AddHttpClient<Flexis.Application.JobApplication.Jobright.IJobrightGateway, Flexis.Infrastructure.Jobright.JobrightClient>();
        services.AddHttpClient<Flexis.Application.JobApplication.Fetch.IHimalayasGateway, Flexis.Infrastructure.JobBoards.HimalayasClient>();
        services.AddHttpClient<Flexis.Infrastructure.JobBoards.GreenhouseClient>();
        services.AddHttpClient<Flexis.Infrastructure.JobBoards.LeverClient>();
        services.AddHttpClient<Flexis.Infrastructure.JobBoards.AshbyClient>();
        services.AddTransient<Flexis.Application.JobApplication.Fetch.IJobBoardGateway>(provider => provider.GetRequiredService<Flexis.Infrastructure.JobBoards.GreenhouseClient>());
        services.AddTransient<Flexis.Application.JobApplication.Fetch.IJobBoardGateway>(provider => provider.GetRequiredService<Flexis.Infrastructure.JobBoards.LeverClient>());
        services.AddTransient<Flexis.Application.JobApplication.Fetch.IJobBoardGateway>(provider => provider.GetRequiredService<Flexis.Infrastructure.JobBoards.AshbyClient>());
        services.AddTransient<IMailClassifierGateway>(provider => provider.GetRequiredService<OpenAiClient>());
        services.AddTransient<IMailClassifierGateway>(provider => provider.GetRequiredService<ClaudeClient>());
        services.AddTransient<IAiJsonGateway>(provider => provider.GetRequiredService<OpenAiClient>());
        services.AddTransient<IAiJsonGateway>(provider => provider.GetRequiredService<ClaudeClient>());
        services.AddSingleton<IGoogleTokenProtector, AesGoogleTokenProtector>();
        services.AddSingleton<IIssueLog, FileIssueLog>();
        services.AddSingleton<IGoogleOAuthStateStore, MemoryGoogleOAuthStateStore>();
        services.AddSingleton<IMicrosoftOAuthStateStore, MemoryMicrosoftOAuthStateStore>();
        services.AddSingleton<IFrontendOrigins, ConfigurationFrontendOrigins>();
        services.AddScoped<IGoogleConnectionRepository, GoogleConnectionRepository>();
        services.AddScoped<IGoogleClientCredentialStore, GoogleClientCredentialStore>();
        services.AddScoped<IGoogleFallbackGrantRepository, GoogleFallbackGrantRepository>();
        services.AddScoped<IMicrosoftClientCredentialStore, MicrosoftClientCredentialStore>();
        services.AddScoped<IJobCatalogRepository, JobCatalogRepository>();
        services.AddScoped<Flexis.Application.Calendar.ICalendarSettingsRepository, CalendarSettingsRepository>();
        services.AddScoped<Flexis.Application.Calendar.ICalendarActivityRepository, CalendarActivityRepository>();
        services.AddScoped<Flexis.Application.JobApplication.Jobright.IJobrightConnectionRepository, Flexis.Infrastructure.Persistence.Postgres.JobApplication.JobrightConnectionRepository>();
        services.AddScoped<Flexis.Application.JobApplication.Fetch.IJobFetchRepository, Flexis.Infrastructure.Persistence.Postgres.JobApplication.JobFetchRepository>();
        services.AddScoped<Flexis.Application.JobApplication.IJobListingIdentityRepository, Flexis.Infrastructure.Persistence.Postgres.JobApplication.JobListingIdentityRepository>();
        services.AddScoped<Flexis.Application.JobApplication.IJobInterviewRepository, Flexis.Infrastructure.Persistence.Postgres.JobApplication.JobInterviewRepository>();
        services.AddScoped<Flexis.Application.Notifications.IUserNotificationRepository, Flexis.Infrastructure.Persistence.Postgres.UserNotificationRepository>();
        services.AddScoped<Flexis.Application.Desktop.IDesktopRepository, Flexis.Infrastructure.Persistence.Postgres.DesktopRepository>();
        services.AddSingleton<Flexis.Application.Desktop.IDesktopReleaseStore, Flexis.Infrastructure.Desktop.FileDesktopReleaseStore>();
        services.AddScoped<Flexis.Application.Ai.IAiApiKeyRepository, Flexis.Infrastructure.Persistence.Postgres.Ai.AiApiKeyRepository>();
        services.AddScoped<Flexis.Application.Ai.IAiUsageRepository, Flexis.Infrastructure.Persistence.Postgres.Ai.AiUsageRepository>();
        services.AddScoped<IJobPipelineRepository, JobPipelineRepository>();
        services.AddScoped<IJobProfileBannedRepository, JobProfileBannedRepository>();
        services.AddScoped<IProfileStatusUnlockRepository, ProfileStatusUnlockRepository>();
        services.AddScoped<IJobFinancialInvoiceRepository, JobFinancialInvoiceRepository>();
        services.AddSingleton<IStatusUnlockSource, ProfileStatusUnlockSource>();
        services.AddScoped<IJobFinancialSettingsRepository, JobFinancialSettingsRepository>();
        services.AddScoped<IJobFinancialSnapshotRepository, JobFinancialSnapshotRepository>();
        services.AddScoped<IJobProfileStatisticsSnapshotRepository, JobProfileStatisticsSnapshotRepository>();
        services.AddScoped<IJobListingCopyRepository, JobListingCopyRepository>();
        services.AddScoped<IJobListingStatusRepository, JobListingStatusRepository>();
        services.AddScoped<IJobListingProjectionRepository, JobListingProjectionRepository>();
        services.AddScoped<IJobSheetSyncStateRepository, JobSheetSyncStateRepository>();
        services.AddScoped<IJobResumeRepository, JobResumeRepository>();
        services.AddScoped<IJobResumeRunStore, JobResumeRunStore>();
        services.AddScoped<IJobApplicationLogRepository, JobApplicationLogRepository>();
        services.AddScoped<IMailCheckSettingsRepository, MailCheckSettingsRepository>();
        services.AddScoped<IMailCheckProcessedMessageRepository, MailCheckProcessedMessageRepository>();
        services.AddScoped<IMailIdTrail, MailIdTrail>();
        services.AddScoped<IMailCheckMessageQuery, MailCheckMessageQuery>();
        services.AddScoped<IMailCheckActionLogRepository, MailCheckActionLogRepository>();
        services.AddScoped<IMailCheckUsageHourRepository, MailCheckUsageHourRepository>();
        services.AddScoped<IMailConnectionRepository, MailConnectionRepository>();
        services.AddScoped<IMailCheckScanStateRepository, MailCheckScanStateRepository>();
        // Workers:Enabled=false runs the API without any background work (test instances, ADR 061 testing).
        var workersEnabled = configuration.GetValue("Workers:Enabled", true);
        // The resume worker also resumes stored unfinished runs on start. Workers:ResumeGeneration overrides
        // Workers:Enabled for it alone (a test instance can run only this worker).
        if (configuration.GetValue("Workers:ResumeGeneration", workersEnabled))
        {
            services.AddHostedService<JobResumeGenerationWorker>();
        }

        if (workersEnabled)
        {
            services.AddHostedService<MailCheckAutoCheckWorker>();
            services.AddHostedService<Flexis.Infrastructure.JobBoards.JobFetchWorker>();
            services.AddHostedService<Flexis.Infrastructure.Automation.PipelineAutomationWorker>();
            services.AddHostedService<Flexis.Infrastructure.Automation.ProfileSheetLayoutWorker>();
            services.AddHostedService<Flexis.Infrastructure.Automation.ApplicationTrackingWorker>();
        }

        services.AddScoped<Flexis.Application.Automation.IPipelineAutomationRepository, Flexis.Infrastructure.Persistence.Postgres.Automation.PipelineAutomationRepository>();

        services.AddSingleton<IMongoClient>(serviceProvider =>
        {
            var settings = serviceProvider.GetRequiredService<IOptions<MongoSettings>>().Value;
            var clientSettings = MongoClientSettings.FromConnectionString(settings.ConnectionString);
            clientSettings.ServerSelectionTimeout = TimeSpan.FromSeconds(3);
            clientSettings.ConnectTimeout = TimeSpan.FromSeconds(3);
            return new MongoClient(clientSettings);
        });

        services.AddSingleton(serviceProvider =>
        {
            var settings = serviceProvider.GetRequiredService<IOptions<MongoSettings>>().Value;
            var client = serviceProvider.GetRequiredService<IMongoClient>();
            return client.GetDatabase(settings.Database);
        });

        services.AddScoped<IUserRepository, UserRepository>();
        services.AddScoped<Flexis.Application.Groups.IGroupRepository, Flexis.Infrastructure.Persistence.Postgres.Groups.GroupRepository>();
        services.AddScoped<Flexis.Application.Groups.IImpersonationRepository, Flexis.Infrastructure.Persistence.Postgres.Groups.ImpersonationRepository>();
        services.AddSingleton<IUserPasswordHasher, AspNetUserPasswordHasher>();
        services.AddSingleton<IAccessTokenIssuer, JwtAccessTokenIssuer>();

        services.AddHealthChecks()
            .AddDbContextCheck<FlexisDbContext>("postgres")
            .AddCheck<MongoHealthCheck>("mongo", timeout: TimeSpan.FromSeconds(3));

        Flexis.Infrastructure.Assistant.AssistantInfrastructureExtensions.AddAssistantInfrastructure(services);
        return services;
    }

    private static HttpClientHandler CreateProxyHttpHandler()
    {
        return new HttpClientHandler
        {
            UseProxy = true,
            Proxy = HttpClient.DefaultProxy,
            AutomaticDecompression = System.Net.DecompressionMethods.All
        };
    }
}
