using Flexis.Domain.Automation;

namespace Flexis.Application.Automation;

public sealed record PipelineAutomationDto(
    Guid PipelineId,
    Guid ProfileId,
    string ProfileTitle,
    string SourceTitle,
    string LocationName,
    bool Enabled,
    int IntervalHours,
    bool GenerateResumes,
    DateTimeOffset? NextRunAt,
    DateTimeOffset? LastRunAt,
    string LastStatus,
    string LastMessage,
    /// <summary>Why resumes can't be generated for this profile (no prompt, no API key…), or null when ready.</summary>
    string? ResumeBlockedReason);

public sealed record AutomationRunItemDto(
    Guid PipelineId,
    string Label,
    bool GenerateResumes,
    string State,
    string Message,
    int Added,
    int ResumesQueued);

/// <param name="State"><c>queued</c>, <c>running</c>, or <c>done</c>.</param>
/// <param name="Outcome"><c>ok</c>, <c>warning</c>, or <c>failed</c> once done.</param>
public sealed record AutomationRunDto(
    Guid Id,
    string Trigger,
    DateTimeOffset QueuedAt,
    DateTimeOffset? StartedAt,
    DateTimeOffset? FinishedAt,
    string State,
    string Outcome,
    string Message,
    bool Stopping,
    int Added,
    int ResumesQueued,
    IReadOnlyList<AutomationRunItemDto> Items);

public sealed record AutomationPipelinesDto(
    IReadOnlyList<PipelineAutomationDto> Pipelines,
    IReadOnlyList<int> IntervalOptions,
    int DefaultIntervalHours,
    int MaxResumesPerRun,
    AutomationRunDto? Running,
    AutomationRunDto? LastRun);

public sealed record PipelineAutomationWriteRequest(bool Enabled, int IntervalHours, bool GenerateResumes);

/// <param name="PipelineIds">Pipelines to run; null or empty = every pipeline.</param>
public sealed record AutomationRunRequest(IReadOnlyList<Guid>? PipelineIds, bool GenerateResumes);

public interface IPipelineAutomationRepository
{
    Task<IReadOnlyList<PipelineAutomation>> ListAsync(Guid userId, CancellationToken cancellationToken);

    Task<IReadOnlyList<PipelineAutomation>> ListDueAsync(DateTimeOffset now, CancellationToken cancellationToken);

    Task AddAsync(PipelineAutomation automation, CancellationToken cancellationToken);

    Task SaveChangesAsync(CancellationToken cancellationToken);
}
