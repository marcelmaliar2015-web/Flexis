using Flexis.Domain.Ai;
using Flexis.Domain.Google;
using Flexis.Domain.JobApplication;
using Flexis.Domain.MailCheck;
using Flexis.Domain.Microsoft;
using Flexis.Domain.Users;
using Microsoft.EntityFrameworkCore;

namespace Flexis.Infrastructure.Persistence.Postgres;

public sealed class FlexisDbContext : DbContext
{
    public FlexisDbContext(DbContextOptions<FlexisDbContext> options)
        : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();

    public DbSet<Flexis.Domain.Groups.Group> Groups => Set<Flexis.Domain.Groups.Group>();

    public DbSet<Flexis.Domain.Groups.GroupMembership> GroupMemberships => Set<Flexis.Domain.Groups.GroupMembership>();

    public DbSet<Flexis.Domain.Groups.GroupCustomRole> GroupRoles => Set<Flexis.Domain.Groups.GroupCustomRole>();

    public DbSet<Flexis.Domain.Groups.ImpersonationSession> ImpersonationSessions => Set<Flexis.Domain.Groups.ImpersonationSession>();

    public DbSet<Flexis.Domain.Groups.ImpersonationAuditEntry> ImpersonationAuditEntries => Set<Flexis.Domain.Groups.ImpersonationAuditEntry>();

    public DbSet<GoogleConnection> GoogleConnections => Set<GoogleConnection>();

    public DbSet<GoogleClientCredentials> GoogleClientCredentials => Set<GoogleClientCredentials>();

    public DbSet<GoogleFallbackGrant> GoogleFallbackGrants => Set<GoogleFallbackGrant>();

    public DbSet<MicrosoftClientCredentials> MicrosoftClientCredentials => Set<MicrosoftClientCredentials>();

    public DbSet<JobCatalogItem> JobCatalogItems => Set<JobCatalogItem>();

    public DbSet<JobrightConnection> JobrightConnections => Set<JobrightConnection>();

    public DbSet<JobFetchPreset> JobFetchPresets => Set<JobFetchPreset>();

    public DbSet<JobFetchFeed> JobFetchFeeds => Set<JobFetchFeed>();

    public DbSet<JobFetchBoard> JobFetchBoards => Set<JobFetchBoard>();

    public DbSet<JobFetchBoardProbe> JobFetchBoardProbes => Set<JobFetchBoardProbe>();

    public DbSet<JobFetchBoardFeedStat> JobFetchBoardFeedStats => Set<JobFetchBoardFeedStat>();

    public DbSet<JobFetchAddedJob> JobFetchAddedJobs => Set<JobFetchAddedJob>();

    public DbSet<JobFetchHistoryEntry> JobFetchHistory => Set<JobFetchHistoryEntry>();

    public DbSet<JobFetchRun> JobFetchRuns => Set<JobFetchRun>();

    public DbSet<JobListingIdentity> JobListingIdentities => Set<JobListingIdentity>();

    public DbSet<JobInterview> JobInterviews => Set<JobInterview>();

    public DbSet<JobInterviewSuggestion> JobInterviewSuggestions => Set<JobInterviewSuggestion>();

    public DbSet<Flexis.Domain.Notifications.UserNotificationState> UserNotificationStates => Set<Flexis.Domain.Notifications.UserNotificationState>();

    public DbSet<Flexis.Domain.Notifications.UserNotificationPreferences> UserNotificationPreferences => Set<Flexis.Domain.Notifications.UserNotificationPreferences>();
    public DbSet<Flexis.Domain.Calendar.UserCalendarSettings> UserCalendarSettings => Set<Flexis.Domain.Calendar.UserCalendarSettings>();

    public DbSet<Flexis.Domain.Desktop.DesktopDevice> DesktopDevices => Set<Flexis.Domain.Desktop.DesktopDevice>();

    public DbSet<Flexis.Domain.Desktop.DesktopPairing> DesktopPairings => Set<Flexis.Domain.Desktop.DesktopPairing>();

    public DbSet<Flexis.Domain.Desktop.DesktopMailEvent> DesktopMailEvents => Set<Flexis.Domain.Desktop.DesktopMailEvent>();
    public DbSet<Flexis.Domain.Automation.PipelineAutomation> PipelineAutomations => Set<Flexis.Domain.Automation.PipelineAutomation>();

    public DbSet<JobPipelineEntry> JobPipelineEntries => Set<JobPipelineEntry>();

    public DbSet<JobProfileBannedCompany> JobProfileBannedCompanies => Set<JobProfileBannedCompany>();

    public DbSet<ProfileStatusUnlock> ProfileStatusUnlocks => Set<ProfileStatusUnlock>();
    public DbSet<JobFinancialInvoice> JobFinancialInvoices => Set<JobFinancialInvoice>();

    public DbSet<JobFinancialSettings> JobFinancialSettings => Set<JobFinancialSettings>();

    public DbSet<JobFinancialSnapshot> JobFinancialSnapshots => Set<JobFinancialSnapshot>();

    public DbSet<JobProfileStatisticsSnapshot> JobProfileStatisticsSnapshots => Set<JobProfileStatisticsSnapshot>();

    public DbSet<JobListingCopyBatch> JobListingCopyBatches => Set<JobListingCopyBatch>();

    public DbSet<JobListingCopyItem> JobListingCopyItems => Set<JobListingCopyItem>();

    public DbSet<JobListingStatusState> JobListingStatusStates => Set<JobListingStatusState>();

    public DbSet<JobListingStatusEvent> JobListingStatusEvents => Set<JobListingStatusEvent>();

    public DbSet<JobListingProjection> JobListingProjections => Set<JobListingProjection>();

    public DbSet<JobSheetSyncState> JobSheetSyncStates => Set<JobSheetSyncState>();

    public DbSet<JobResumeSettings> JobResumeSettings => Set<JobResumeSettings>();

    public DbSet<JobProfileResumeSettings> JobProfileResumeSettings => Set<JobProfileResumeSettings>();

    public DbSet<JobResumeGeneration> JobResumeGenerations => Set<JobResumeGeneration>();

    public DbSet<JobApplicationLog> JobApplicationLogs => Set<JobApplicationLog>();

    public DbSet<MailCheckSettings> MailCheckSettings => Set<MailCheckSettings>();

    public DbSet<AiApiKey> AiApiKeys => Set<AiApiKey>();

    public DbSet<AiUsageEvent> AiUsageEvents => Set<AiUsageEvent>();

    public DbSet<JobResumeGenerationPrompt> JobResumeGenerationPrompts => Set<JobResumeGenerationPrompt>();

    public DbSet<MailCheckProcessedMessage> MailCheckProcessedMessages => Set<MailCheckProcessedMessage>();

    public DbSet<MailCheckActionLog> MailCheckActionLogs => Set<MailCheckActionLog>();

    public DbSet<MailCheckUsageHour> MailCheckUsageHours => Set<MailCheckUsageHour>();

    public DbSet<MailConnection> MailConnections => Set<MailConnection>();

    public DbSet<MailCheckScanState> MailCheckScanStates => Set<MailCheckScanState>();

    public DbSet<Flexis.Domain.Assistant.AssistantGroupSettings> AssistantSettings => Set<Flexis.Domain.Assistant.AssistantGroupSettings>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(FlexisDbContext).Assembly);
    }
}
