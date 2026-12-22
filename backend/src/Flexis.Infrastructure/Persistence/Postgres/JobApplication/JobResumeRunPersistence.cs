using Flexis.Application.JobApplication;
using Flexis.Domain.Groups;
using Flexis.Domain.JobApplication;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Flexis.Infrastructure.Persistence.Postgres.JobApplication;

/// <summary>Row of job_resume_runs: one resume generation run (see <see cref="IJobResumeRunStore"/>).</summary>
internal sealed class JobResumeRunRow
{
    public const int MaxErrorLength = 1000;

    public Guid Id { get; set; }

    /// <summary>The group (stored like every work table's owner id).</summary>
    public Guid UserId { get; set; }

    public Guid ProfileId { get; set; }

    public string ProfileTitle { get; set; } = string.Empty;

    public string Provider { get; set; } = string.Empty;

    public string Model { get; set; } = string.Empty;

    /// <summary>running, completed, or cancelled.</summary>
    public string State { get; set; } = "running";

    public int Total { get; set; }

    public int Succeeded { get; set; }

    public int Failed { get; set; }

    public int Skipped { get; set; }

    public string? LastError { get; set; }

    public DateTimeOffset StartedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }

    public DateTimeOffset? FinishedAt { get; set; }

    public List<JobResumeRunItemRow> Items { get; set; } = [];
}

/// <summary>Row of job_resume_run_items: one listing of a run, in run order.</summary>
internal sealed class JobResumeRunItemRow
{
    public Guid RunId { get; set; }

    public int Ordinal { get; set; }

    public int RowNumber { get; set; }

    public string ListingKey { get; set; } = string.Empty;

    public string CompanyName { get; set; } = string.Empty;

    public string Position { get; set; } = string.Empty;

    public string Link { get; set; } = string.Empty;

    /// <summary>The JD as read when the run started, so a resumed run doesn't need the sheet.</summary>
    public string Jd { get; set; } = string.Empty;

    /// <summary>queued, running, succeeded, failed, or skipped.</summary>
    public string State { get; set; } = "queued";

    public string? Url { get; set; }

    public string? Error { get; set; }

    public DateTimeOffset? StartedAt { get; set; }

    public DateTimeOffset? FinishedAt { get; set; }
}

internal sealed class JobResumeRunRowConfiguration : IEntityTypeConfiguration<JobResumeRunRow>
{
    public void Configure(EntityTypeBuilder<JobResumeRunRow> builder)
    {
        builder.ToTable("job_resume_runs");
        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).ValueGeneratedNever();
        builder.Property(item => item.ProfileTitle).IsRequired().HasMaxLength(300);
        builder.Property(item => item.Provider).IsRequired().HasMaxLength(32);
        builder.Property(item => item.Model).IsRequired().HasMaxLength(128);
        builder.Property(item => item.State).IsRequired().HasMaxLength(16);
        builder.Property(item => item.LastError).HasMaxLength(JobResumeRunRow.MaxErrorLength);
        builder.HasIndex(item => item.State);
        builder.HasIndex(item => new { item.UserId, item.StartedAt });
        builder.HasIndex(item => new { item.ProfileId, item.State });
        builder.HasMany(item => item.Items)
            .WithOne()
            .HasForeignKey(item => item.RunId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<Group>()
            .WithMany()
            .HasForeignKey(item => item.UserId)
            .OnDelete(DeleteBehavior.Cascade);
        builder.HasOne<JobCatalogItem>()
            .WithMany()
            .HasForeignKey(item => item.ProfileId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}

internal sealed class JobResumeRunItemRowConfiguration : IEntityTypeConfiguration<JobResumeRunItemRow>
{
    public void Configure(EntityTypeBuilder<JobResumeRunItemRow> builder)
    {
        builder.ToTable("job_resume_run_items");
        builder.HasKey(item => new { item.RunId, item.Ordinal });
        builder.Property(item => item.Ordinal).ValueGeneratedNever();
        builder.Property(item => item.ListingKey).IsRequired();
        builder.Property(item => item.CompanyName).IsRequired();
        builder.Property(item => item.Position).IsRequired();
        builder.Property(item => item.Link).IsRequired();
        builder.Property(item => item.Jd).IsRequired();
        builder.Property(item => item.State).IsRequired().HasMaxLength(16);
        builder.Property(item => item.Error).HasMaxLength(JobResumeRunRow.MaxErrorLength);
    }
}

/// <summary>
/// Postgres store of resume generation runs. Writes go straight to the database (insert, then ExecuteUpdate) and
/// never track entities, so they don't mix with other pending changes of the request's or worker's context.
/// </summary>
internal sealed class JobResumeRunStore : IJobResumeRunStore
{
    private readonly FlexisDbContext _db;

    public JobResumeRunStore(FlexisDbContext db)
    {
        _db = db;
    }

    public async Task InsertAsync(JobResumeRunRecord run, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var row = new JobResumeRunRow
        {
            Id = run.RunId,
            UserId = run.UserId,
            ProfileId = run.ProfileId,
            ProfileTitle = Truncate(run.ProfileTitle, 300)!,
            Provider = run.Provider,
            Model = run.Model,
            StartedAt = run.StartedAt,
            Items = run.Items.Select(item => new JobResumeRunItemRow
            {
                RunId = run.RunId,
                Ordinal = item.Ordinal,
                RowNumber = item.RowNumber,
                ListingKey = item.ListingKey,
                CompanyName = item.CompanyName,
                Position = item.Position,
                Link = item.Link,
                Jd = item.Jd
            }).ToList()
        };
        ApplyHeader(row, run, now);
        foreach (var item in row.Items)
        {
            ApplyItem(item, run.Items.First(record => record.Ordinal == item.Ordinal));
        }

        _db.Add(row);
        try
        {
            await _db.SaveChangesAsync(cancellationToken);
        }
        finally
        {
            _db.Entry(row).State = EntityState.Detached;
            foreach (var item in row.Items)
            {
                _db.Entry(item).State = EntityState.Detached;
            }
        }
    }

    public async Task UpdateAsync(JobResumeRunRecord run, IReadOnlyCollection<int>? ordinals, CancellationToken cancellationToken)
    {
        var header = new JobResumeRunRow();
        ApplyHeader(header, run, DateTimeOffset.UtcNow);
        var items = ordinals is null ? run.Items : run.Items.Where(item => ordinals.Contains(item.Ordinal)).ToArray();

        // One transaction per write, so a reader never sees counters that disagree with the items.
        await using var transaction = _db.Database.CurrentTransaction is null
            ? await _db.Database.BeginTransactionAsync(cancellationToken)
            : null;
        foreach (var record in items)
        {
            var item = new JobResumeRunItemRow();
            ApplyItem(item, record);
            await _db.Set<JobResumeRunItemRow>()
                .Where(row => row.RunId == run.RunId && row.Ordinal == record.Ordinal)
                .ExecuteUpdateAsync(
                    setters => setters
                        .SetProperty(row => row.State, item.State)
                        .SetProperty(row => row.Url, item.Url)
                        .SetProperty(row => row.Error, item.Error)
                        .SetProperty(row => row.StartedAt, item.StartedAt)
                        .SetProperty(row => row.FinishedAt, item.FinishedAt),
                    cancellationToken);
        }

        await _db.Set<JobResumeRunRow>()
            .Where(row => row.Id == run.RunId)
            .ExecuteUpdateAsync(
                setters => setters
                    .SetProperty(row => row.State, header.State)
                    .SetProperty(row => row.Total, header.Total)
                    .SetProperty(row => row.Succeeded, header.Succeeded)
                    .SetProperty(row => row.Failed, header.Failed)
                    .SetProperty(row => row.Skipped, header.Skipped)
                    .SetProperty(row => row.LastError, header.LastError)
                    .SetProperty(row => row.UpdatedAt, header.UpdatedAt)
                    .SetProperty(row => row.FinishedAt, header.FinishedAt),
                cancellationToken);
        if (transaction is not null)
        {
            await transaction.CommitAsync(cancellationToken);
        }
    }

    public async Task<JobResumeRunRecord?> GetAsync(Guid runId, CancellationToken cancellationToken) =>
        (await LoadAsync(Headers().Where(item => item.Id == runId), withJd: false, cancellationToken)).FirstOrDefault();

    /// <summary>Recovery needs the JDs: a resumed run generates from them.</summary>
    public Task<IReadOnlyList<JobResumeRunRecord>> ListUnfinishedAsync(CancellationToken cancellationToken) =>
        LoadAsync(Headers().Where(item => item.State == "running").OrderBy(item => item.StartedAt), withJd: true, cancellationToken);

    public Task<IReadOnlyList<JobResumeRunRecord>> ListForUserAsync(
        Guid userId,
        DateTimeOffset finishedSince,
        CancellationToken cancellationToken) =>
        LoadAsync(
            Headers()
                .Where(item => item.UserId == userId && (item.State == "running" || item.FinishedAt >= finishedSince))
                .OrderByDescending(item => item.StartedAt),
            withJd: false,
            cancellationToken);

    public async Task<JobResumeRunRecord?> GetUnfinishedForProfileAsync(Guid userId, Guid profileId, CancellationToken cancellationToken) =>
        (await LoadAsync(
            Headers()
                .Where(item => item.UserId == userId && item.ProfileId == profileId && item.State == "running")
                .OrderByDescending(item => item.StartedAt)
                .Take(1),
            withJd: false,
            cancellationToken))
        .FirstOrDefault();

    public async Task<IReadOnlyList<JobResumeRunGenerationOutcome>> ListGenerationOutcomesAsync(Guid runId, CancellationToken cancellationToken) =>
        await _db.JobResumeGenerations
            .AsNoTracking()
            .Where(item => item.RunId == runId)
            .Select(item => new JobResumeRunGenerationOutcome(item.ListingKey, item.Succeeded, item.Url, item.Error, item.CreatedAt))
            .ToListAsync(cancellationToken);

    public Task<int> PruneAsync(DateTimeOffset finishedBefore, CancellationToken cancellationToken) =>
        _db.Set<JobResumeRunRow>()
            .Where(item => item.State != "running" && item.FinishedAt < finishedBefore)
            .ExecuteDeleteAsync(cancellationToken);

    private IQueryable<JobResumeRunRow> Headers() => _db.Set<JobResumeRunRow>().AsNoTracking();

    /// <summary>Loads runs with their items; status reads leave the JD out (it can be 30k characters per item).</summary>
    private async Task<IReadOnlyList<JobResumeRunRecord>> LoadAsync(
        IQueryable<JobResumeRunRow> query,
        bool withJd,
        CancellationToken cancellationToken)
    {
        var runs = await query.ToListAsync(cancellationToken);
        if (runs.Count == 0)
        {
            return [];
        }

        var ids = runs.Select(run => run.Id).ToArray();
        var source = _db.Set<JobResumeRunItemRow>().AsNoTracking().Where(item => ids.Contains(item.RunId));
        var items = withJd
            ? await source.ToListAsync(cancellationToken)
            : await source
                .Select(item => new JobResumeRunItemRow
                {
                    RunId = item.RunId,
                    Ordinal = item.Ordinal,
                    RowNumber = item.RowNumber,
                    ListingKey = item.ListingKey,
                    CompanyName = item.CompanyName,
                    Position = item.Position,
                    Link = item.Link,
                    State = item.State,
                    Url = item.Url,
                    Error = item.Error,
                    StartedAt = item.StartedAt,
                    FinishedAt = item.FinishedAt
                })
                .ToListAsync(cancellationToken);
        var byRun = items.ToLookup(item => item.RunId);
        foreach (var run in runs)
        {
            run.Items = byRun[run.Id].ToList();
        }

        return runs.Select(ToRecord).ToArray();
    }

    private static void ApplyHeader(JobResumeRunRow row, JobResumeRunRecord run, DateTimeOffset now)
    {
        row.State = run.State;
        row.Total = run.Items.Count;
        row.Succeeded = run.Items.Count(item => item.State == "succeeded");
        row.Failed = run.Items.Count(item => item.State == "failed");
        row.Skipped = run.Items.Count(item => item.State == "skipped");
        row.LastError = Truncate(run.LastError, JobResumeRunRow.MaxErrorLength);
        row.UpdatedAt = now;
        row.FinishedAt = run.FinishedAt;
    }

    private static void ApplyItem(JobResumeRunItemRow row, JobResumeRunItemRecord record)
    {
        row.State = record.State;
        row.Url = record.Url;
        row.Error = Truncate(record.Error, JobResumeRunRow.MaxErrorLength);
        row.StartedAt = record.StartedAt;
        row.FinishedAt = record.FinishedAt;
    }

    private static JobResumeRunRecord ToRecord(JobResumeRunRow row) =>
        new(
            row.Id,
            row.UserId,
            row.ProfileId,
            row.ProfileTitle,
            row.Provider,
            row.Model,
            row.State,
            row.StartedAt,
            row.FinishedAt,
            row.LastError,
            row.Items
                .OrderBy(item => item.Ordinal)
                .Select(item => new JobResumeRunItemRecord(
                    item.Ordinal,
                    item.RowNumber,
                    item.ListingKey,
                    item.CompanyName,
                    item.Position,
                    item.Link,
                    item.Jd,
                    item.State,
                    item.Url,
                    item.Error,
                    item.StartedAt,
                    item.FinishedAt))
                .ToArray());

    private static string? Truncate(string? value, int max) =>
        value is null || value.Length <= max ? value : value[..max];
}
