using System.Text.Json;
using Flexis.Application.Common;
using Flexis.Application.Google;
using Flexis.Application.JobApplication.Fetch.Engines;
using Flexis.Application.JobApplication.Jobright;
using Flexis.Domain.JobApplication;

namespace Flexis.Application.JobApplication.Fetch;

/// <summary>
/// Automated job fetch (ADR 064): search presets, feeds (target tab + preset + ordered engines + schedule), the
/// company board directory, and running a feed through its engines into the shared pipeline.
/// </summary>
public sealed class JobFetchService
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    private readonly IJobFetchRepository _repository;
    private readonly IJobrightConnectionRepository _jobright;
    private readonly IJobCatalogRepository _items;
    private readonly GoogleAccessTokenService _tokens;
    private readonly IGoogleSheetsWorkspace _sheets;
    private readonly FetchRunRegistry _runs;
    private readonly JobApplicationActivity _activity;
    private readonly IReadOnlyDictionary<string, IJobFetchEngine> _engines;
    private readonly IReadOnlyDictionary<string, IJobBoardGateway> _boards;

    public JobFetchService(
        IJobFetchRepository repository,
        IJobrightConnectionRepository jobright,
        IJobCatalogRepository items,
        GoogleAccessTokenService tokens,
        IGoogleSheetsWorkspace sheets,
        FetchRunRegistry runs,
        JobApplicationActivity activity,
        JobrightEngine jobrightEngine,
        HimalayasEngine himalayasEngine,
        IEnumerable<IJobBoardGateway> boardGateways)
    {
        _repository = repository;
        _jobright = jobright;
        _items = items;
        _tokens = tokens;
        _sheets = sheets;
        _runs = runs;
        _activity = activity;
        _boards = boardGateways.ToDictionary(gateway => gateway.Provider, StringComparer.Ordinal);
        var engines = new Dictionary<string, IJobFetchEngine>(StringComparer.Ordinal)
        {
            [jobrightEngine.Key] = jobrightEngine,
            [himalayasEngine.Key] = himalayasEngine,
        };
        foreach (var gateway in _boards.Values)
        {
            engines[gateway.Provider] = new CompanyBoardEngine(gateway, repository);
        }

        _engines = engines;
    }

    // ---------------------------------------------------------------- overview

    public async Task<FetchOverviewDto> GetOverviewAsync(Guid userId, CancellationToken cancellationToken)
    {
        await EnsureDefaultPresetsAsync(userId, cancellationToken);
        var presets = await _repository.ListPresetsAsync(userId, cancellationToken);
        var feeds = await _repository.ListFeedsAsync(userId, cancellationToken);
        var history = await _repository.CountHistoryByFeedAsync(userId, cancellationToken);
        var boards = await _repository.ListBoardsAsync(userId, cancellationToken);
        var account = JobrightAccountService.ToDto(await _jobright.GetAsync(userId, cancellationToken));
        return new FetchOverviewDto(
            feeds.OrderBy(feed => feed.CreatedAt).Select(feed => ToDto(feed, presets, history)).ToArray(),
            presets.OrderBy(preset => preset.CreatedAt).Select(preset => ToDto(preset, feeds)).ToArray(),
            FetchEngines.Keys.Select(key => EngineDto(key, account, boards)).ToArray(),
            account,
            new FetchOptionsDto(
                JobFetchFeed.AllowedIntervalHours,
                FetchPresetFilters.PostedWithinOptions,
                JobFetchFeed.MaxNewJobsLimit,
                FetchLocations.Options,
                new FetchPresetFilters()));
    }

    /// <summary>Feeds and their last runs without seeding anything (notifications, dashboard).</summary>
    public async Task<IReadOnlyList<FetchFeedDto>> ListFeedsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var presets = await _repository.ListPresetsAsync(userId, cancellationToken);
        var feeds = await _repository.ListFeedsAsync(userId, cancellationToken);
        return feeds.OrderBy(feed => feed.CreatedAt).Select(feed => ToDto(feed, presets, null)).ToArray();
    }

    private static FetchEngineDto EngineDto(string key, JobrightAccountDto account, IReadOnlyList<JobFetchBoard> boards)
    {
        if (key == FetchEngines.Jobright)
        {
            var (ready, status) = account.SessionState switch
            {
                "connected" => (true, $"Connected{(account.FilterName.Length > 0 ? $" · filter \"{account.FilterName}\"" : string.Empty)}"),
                "expired" => (false, "Session expired — paste a fresh one"),
                _ => (false, "No session — paste your jobright cookie"),
            };
            return new FetchEngineDto(key, FetchEngines.Name(key), FetchEngines.Description(key), ready, status, 0, 0);
        }

        if (FetchEngines.UsesBoards(key))
        {
            var mine = boards.Where(board => board.Provider == key).ToArray();
            var enabled = mine.Count(board => board.Enabled);
            return new FetchEngineDto(
                key,
                FetchEngines.Name(key),
                FetchEngines.Description(key),
                enabled > 0,
                enabled > 0 ? $"{enabled} of {mine.Length} boards on" : "No boards — discover or add companies",
                mine.Length,
                enabled);
        }

        return new FetchEngineDto(key, FetchEngines.Name(key), FetchEngines.Description(key), true, "Public API — no account needed", 0, 0);
    }

    // ---------------------------------------------------------------- presets

    /// <summary>A group with no presets gets the two built-in ones.</summary>
    public async Task EnsureDefaultPresetsAsync(Guid userId, CancellationToken cancellationToken)
    {
        if ((await _repository.ListPresetsAsync(userId, cancellationToken)).Count > 0)
        {
            return;
        }

        await _repository.AddPresetAsync(
            JobFetchPreset.Create(userId, FetchPresetDefaults.UnitedStatesName, FetchPresetDefaults.UnitedStatesDescription, FetchPresetDefaults.UnitedStates.ToJson()),
            cancellationToken);
        await _repository.AddPresetAsync(
            JobFetchPreset.Create(userId, FetchPresetDefaults.LatinAmericaName, FetchPresetDefaults.LatinAmericaDescription, FetchPresetDefaults.LatinAmerica.ToJson()),
            cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
    }

    public async Task<FetchPresetDto> CreatePresetAsync(Guid userId, FetchPresetRequest request, CancellationToken cancellationToken)
    {
        var (name, description, filters) = await ValidatePresetAsync(userId, null, request, cancellationToken);
        var preset = JobFetchPreset.Create(userId, name, description, filters.ToJson());
        await _repository.AddPresetAsync(preset, cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(preset, []);
    }

    public async Task<FetchPresetDto> UpdatePresetAsync(Guid userId, Guid presetId, FetchPresetRequest request, CancellationToken cancellationToken)
    {
        var preset = await RequirePresetAsync(userId, presetId, cancellationToken);
        var (name, description, filters) = await ValidatePresetAsync(userId, presetId, request, cancellationToken);
        preset.Update(name, description, filters.ToJson());
        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(preset, await _repository.ListFeedsAsync(userId, cancellationToken));
    }

    public async Task<FetchPresetDto> DuplicatePresetAsync(Guid userId, Guid presetId, CancellationToken cancellationToken)
    {
        var source = await RequirePresetAsync(userId, presetId, cancellationToken);
        var names = (await _repository.ListPresetsAsync(userId, cancellationToken)).Select(item => item.Name).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var name = $"{source.Name} (copy)";
        for (var index = 2; names.Contains(name); index++)
        {
            name = $"{source.Name} (copy {index})";
        }

        if (name.Length > JobFetchPreset.MaxNameLength)
        {
            name = name[..JobFetchPreset.MaxNameLength];
        }

        var preset = JobFetchPreset.Create(userId, name, source.Description, source.FiltersJson);
        await _repository.AddPresetAsync(preset, cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(preset, []);
    }

    public async Task DeletePresetAsync(Guid userId, Guid presetId, CancellationToken cancellationToken)
    {
        var preset = await RequirePresetAsync(userId, presetId, cancellationToken);
        var users = (await _repository.ListFeedsAsync(userId, cancellationToken)).Where(feed => feed.PresetId == presetId).ToArray();
        if (users.Length > 0)
        {
            throw new ConflictException(
                $"\"{preset.Name}\" is used by {string.Join(", ", users.Select(feed => $"\"{feed.Name}\""))}. Choose another preset there first.");
        }

        _repository.RemovePreset(preset);
        await _repository.SaveChangesAsync(cancellationToken);
    }

    private async Task<(string Name, string Description, FetchPresetFilters Filters)> ValidatePresetAsync(
        Guid userId,
        Guid? presetId,
        FetchPresetRequest request,
        CancellationToken cancellationToken)
    {
        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0)
        {
            throw new ValidationFailedException("Give the preset a name.");
        }

        if (name.Length > JobFetchPreset.MaxNameLength)
        {
            throw new ValidationFailedException($"Preset names are {JobFetchPreset.MaxNameLength} characters at most.");
        }

        var description = (request.Description ?? string.Empty).Trim();
        if (description.Length > JobFetchPreset.MaxDescriptionLength)
        {
            throw new ValidationFailedException($"The description is {JobFetchPreset.MaxDescriptionLength} characters at most.");
        }

        var presets = await _repository.ListPresetsAsync(userId, cancellationToken);
        if (presets.Any(item => item.Id != presetId && string.Equals(item.Name, name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new ConflictException($"A preset named \"{name}\" already exists.");
        }

        var filters = (request.Filters ?? new FetchPresetFilters()).Normalized();
        return (name, description, filters);
    }

    private async Task<JobFetchPreset> RequirePresetAsync(Guid userId, Guid presetId, CancellationToken cancellationToken) =>
        await _repository.GetPresetAsync(userId, presetId, cancellationToken)
        ?? throw new NotFoundException("Preset was not found.");

    // ---------------------------------------------------------------- feeds

    public async Task<FetchFeedDto> CreateFeedAsync(Guid userId, FetchFeedRequest request, CancellationToken cancellationToken)
    {
        var presetId = request.PresetId ?? throw new ValidationFailedException("Choose a search preset.");
        var feed = JobFetchFeed.Create(userId, "Feed", presetId);
        await ApplyFeedAsync(userId, feed, request, isNew: true, cancellationToken);
        await _repository.AddFeedAsync(feed, cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
        return await FeedDtoAsync(userId, feed, cancellationToken);
    }

    public async Task<FetchFeedDto> UpdateFeedAsync(Guid userId, Guid feedId, FetchFeedRequest request, CancellationToken cancellationToken)
    {
        var feed = await RequireFeedAsync(userId, feedId, cancellationToken);
        await ApplyFeedAsync(userId, feed, request, isNew: false, cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
        return await FeedDtoAsync(userId, feed, cancellationToken);
    }

    public async Task DeleteFeedAsync(Guid userId, Guid feedId, CancellationToken cancellationToken)
    {
        var feed = await RequireFeedAsync(userId, feedId, cancellationToken);
        if (_runs.Get(feedId) is not null)
        {
            throw new ConflictException("This feed is running. Delete it after the run finishes.");
        }

        await _repository.DeleteHistoryAsync(feedId, null, cancellationToken);
        _repository.RemoveFeed(feed);
        await _repository.SaveChangesAsync(cancellationToken);
    }

    public async Task<FetchFeedDto> RequestRunAsync(Guid userId, Guid feedId, bool preview, CancellationToken cancellationToken)
    {
        var feed = await RequireFeedAsync(userId, feedId, cancellationToken);
        if (!feed.HasTarget)
        {
            throw new ValidationFailedException("Choose the source and location tab first, then save.");
        }

        var engines = FeedEngineSettings.ListFromJson(feed.EnginesJson).Where(engine => engine.Enabled).ToArray();
        if (engines.Length == 0)
        {
            throw new ValidationFailedException("Turn on at least one engine for this feed.");
        }

        if (!_runs.TryQueue(userId, feedId, preview ? "preview" : "manual"))
        {
            throw new ConflictException("This feed is already running.");
        }

        return await FeedDtoAsync(userId, feed, cancellationToken);
    }

    /// <summary>Stops the feed's queued or running run (preview included). Jobs already found are kept.</summary>
    public async Task<FetchFeedDto> CancelRunAsync(Guid userId, Guid feedId, CancellationToken cancellationToken)
    {
        var feed = await RequireFeedAsync(userId, feedId, cancellationToken);
        _runs.Cancel(userId, feedId);
        return await FeedDtoAsync(userId, feed, cancellationToken);
    }

    public async Task<FetchFeedDto> ClearHistoryAsync(Guid userId, Guid feedId, CancellationToken cancellationToken)
    {
        var feed = await RequireFeedAsync(userId, feedId, cancellationToken);
        if (_runs.Get(feedId) is not null)
        {
            throw new ConflictException("This feed is running. Clear the history after it finishes.");
        }

        await _repository.DeleteHistoryAsync(feedId, null, cancellationToken);
        if (FeedEngineSettings.ListFromJson(feed.EnginesJson).Any(engine => engine.Enabled && engine.Engine == FetchEngines.Jobright)
            && await _jobright.GetAsync(userId, cancellationToken) is { } connection)
        {
            connection.ClearScanAnchor();
            await _jobright.SaveChangesAsync(cancellationToken);
        }

        return await FeedDtoAsync(userId, feed, cancellationToken);
    }

    /// <summary>Queues every enabled feed whose schedule is due. Called by the background worker each minute.</summary>
    public async Task<int> QueueDueAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        var queued = 0;
        foreach (var feed in await _repository.ListScheduledFeedsAsync(cancellationToken))
        {
            if (!feed.IsDue(now))
            {
                continue;
            }

            var engines = FeedEngineSettings.ListFromJson(feed.EnginesJson).Where(engine => engine.Enabled).ToArray();
            if (engines.Length == 0)
            {
                continue;
            }

            // A feed that only uses jobright waits for a working session (as before).
            if (engines.All(engine => engine.Engine == FetchEngines.Jobright)
                && await _jobright.GetAsync(feed.UserId, cancellationToken) is not { IsConnected: true })
            {
                continue;
            }

            if (_runs.TryQueue(feed.UserId, feed.Id, "schedule"))
            {
                queued++;
            }
        }

        return queued;
    }

    private async Task ApplyFeedAsync(Guid userId, JobFetchFeed feed, FetchFeedRequest request, bool isNew, CancellationToken cancellationToken)
    {
        if (_runs.Get(feed.Id) is not null)
        {
            throw new ConflictException("This feed is running. Save your changes after the run finishes.");
        }

        if (request.MaxNewJobs < JobFetchFeed.MinNewJobs || request.MaxNewJobs > JobFetchFeed.MaxNewJobsLimit)
        {
            throw new ValidationFailedException($"New jobs per run must be between {JobFetchFeed.MinNewJobs} and {JobFetchFeed.MaxNewJobsLimit}.");
        }

        if (!JobFetchFeed.AllowedIntervalHours.Contains(request.IntervalHours))
        {
            throw new ValidationFailedException("Choose a schedule from the list.");
        }

        var presetId = request.PresetId ?? throw new ValidationFailedException("Choose a search preset.");
        _ = await RequirePresetAsync(userId, presetId, cancellationToken);

        var sourceId = request.SourceId ?? throw new ValidationFailedException("Choose the source new jobs are added to.");
        var sheetId = request.LocationSheetId ?? throw new ValidationFailedException("Choose the location tab new jobs are added to.");
        var source = await RequireSourceAsync(userId, sourceId, cancellationToken);
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var tabs = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
        var tab = tabs.FirstOrDefault(item => item.SheetId == sheetId)
            ?? throw new NotFoundException("That location tab was not found on the source sheet.");

        var feeds = await _repository.ListFeedsAsync(userId, cancellationToken);
        var others = feeds.Where(item => item.Id != feed.Id).ToArray();
        if (others.FirstOrDefault(item => item.SourceId == sourceId && item.LocationSheetId == sheetId) is { } clash)
        {
            throw new ConflictException($"\"{clash.Name}\" already fills {source.Title} · {tab.Name}. One feed per tab.");
        }

        var engines = FeedEngineSettings.Normalize(request.Engines);
        if (engines.Any(engine => engine.Enabled && engine.Engine == FetchEngines.Jobright)
            && others.FirstOrDefault(item => FeedEngineSettings.ListFromJson(item.EnginesJson)
                .Any(engine => engine.Enabled && engine.Engine == FetchEngines.Jobright)) is { } jobrightFeed)
        {
            throw new ConflictException(
                $"jobright is already on in \"{jobrightFeed.Name}\". jobright has one Recommended feed per account, so only one feed can use it.");
        }

        var name = (request.Name ?? string.Empty).Trim();
        if (name.Length == 0)
        {
            name = $"{source.Title} · {tab.Name}";
        }

        if (name.Length > JobFetchFeed.MaxNameLength)
        {
            name = name[..JobFetchFeed.MaxNameLength];
        }

        if (others.Any(item => string.Equals(item.Name, name, StringComparison.OrdinalIgnoreCase)))
        {
            throw new ConflictException($"A feed named \"{name}\" already exists.");
        }

        feed.Configure(
            name,
            request.Enabled,
            source.Id,
            tab.SheetId,
            tab.Name,
            presetId,
            FeedEngineSettings.ListToJson(engines),
            request.MaxNewJobs,
            request.CatchUpShortfall,
            request.IntervalHours);
        if (request.CompanyLookups is { } lookups && (lookups < 0 || lookups > JobFetchFeed.MaxCompanyLookups))
        {
            throw new ValidationFailedException($"Himalayas company lookups: 0 (off) to {JobFetchFeed.MaxCompanyLookups} per run.");
        }

        feed.SetCompanyDiscovery(request.LearnCompanies ?? feed.LearnCompanies, request.CompanyLookups ?? feed.CompanyLookups);
    }

    private async Task<JobFetchFeed> RequireFeedAsync(Guid userId, Guid feedId, CancellationToken cancellationToken) =>
        await _repository.GetFeedAsync(userId, feedId, cancellationToken)
        ?? throw new NotFoundException("Feed was not found.");

    private async Task<JobCatalogItem> RequireSourceAsync(Guid userId, Guid sourceId, CancellationToken cancellationToken)
    {
        var item = await _items.GetByIdAsync(userId, sourceId, cancellationToken);
        if (item is null || item.Kind != JobCatalogKind.Source)
        {
            throw new NotFoundException("Source was not found.");
        }

        if (string.IsNullOrWhiteSpace(item.SpreadsheetId))
        {
            throw new ValidationFailedException("This source has no Google Sheet.");
        }

        return item;
    }

    private async Task<FetchFeedDto> FeedDtoAsync(Guid userId, JobFetchFeed feed, CancellationToken cancellationToken)
    {
        var presets = await _repository.ListPresetsAsync(userId, cancellationToken);
        var history = new Dictionary<Guid, int> { [feed.Id] = await _repository.CountHistoryAsync(feed.Id, cancellationToken) };
        return ToDto(feed, presets, history);
    }

    private FetchFeedDto ToDto(JobFetchFeed feed, IReadOnlyList<JobFetchPreset> presets, IReadOnlyDictionary<Guid, int>? history)
    {
        var lastRun = feed.LastRunAt is { } at
            ? new FetchLastRunDto(at, feed.LastRunStatus, feed.LastRunMessage, feed.LastRead, feed.LastAdded, feed.LastSkipped)
            : null;
        return new FetchFeedDto(
            feed.Id,
            feed.Name,
            feed.Enabled,
            feed.SourceId,
            feed.LocationSheetId,
            feed.LocationName,
            feed.PresetId,
            presets.FirstOrDefault(preset => preset.Id == feed.PresetId)?.Name ?? string.Empty,
            FeedEngineSettings.Normalize(FeedEngineSettings.ListFromJson(feed.EnginesJson)),
            feed.MaxNewJobs,
            feed.CatchUpShortfall,
            feed.CarryOverJobs,
            feed.RunTarget(),
            feed.IntervalHours,
            feed.NextRunAt(),
            lastRun,
            _runs.Get(feed.Id)?.ToDto(),
            history?.GetValueOrDefault(feed.Id) ?? 0,
            feed.LearnCompanies,
            feed.CompanyLookups);
    }

    private static FetchPresetDto ToDto(JobFetchPreset preset, IReadOnlyList<JobFetchFeed> feeds) => new(
        preset.Id,
        preset.Name,
        preset.Description,
        FetchPresetFilters.FromJson(preset.FiltersJson),
        feeds.Where(feed => feed.PresetId == preset.Id).Select(feed => feed.Name).ToArray(),
        preset.UpdatedAt);

    // ---------------------------------------------------------------- boards

    public async Task<IReadOnlyList<FetchBoardDto>> ListBoardsAsync(Guid userId, CancellationToken cancellationToken) =>
        (await _repository.ListBoardsAsync(userId, cancellationToken))
            .OrderBy(board => board.Provider)
            .ThenBy(board => board.CompanyName.Length > 0 ? board.CompanyName : board.Token, StringComparer.OrdinalIgnoreCase)
            .Select(ToDto)
            .ToArray();

    /// <summary>Adds boards for every Greenhouse/Lever/Ashby link already in the user's sheets.</summary>
    public async Task<FetchBoardDiscoveryDto> DiscoverBoardsAsync(Guid userId, CancellationToken cancellationToken)
    {
        var (found, added) = await AddBoardsFromLinksAsync(userId, await _repository.ListKnownLinksAsync(userId, cancellationToken), "discovered", cancellationToken);
        return new FetchBoardDiscoveryDto(found, added, await ListBoardsAsync(userId, cancellationToken));
    }

    /// <summary>Adds (and saves) a board for every Greenhouse / Lever / Ashby link not in the directory yet.</summary>
    private async Task<(int Found, int Added)> AddBoardsFromLinksAsync(
        Guid userId,
        IEnumerable<(string Link, string Company)> links,
        string origin,
        CancellationToken cancellationToken)
    {
        var existing = (await _repository.ListBoardsAsync(userId, cancellationToken))
            .Select(board => $"{board.Provider}:{board.Token.ToLowerInvariant()}")
            .ToHashSet(StringComparer.Ordinal);
        var found = new Dictionary<string, (string Provider, string Token, string Company)>(StringComparer.Ordinal);
        foreach (var (link, company) in links)
        {
            if (FetchKeys.Board(link) is { } board)
            {
                found.TryAdd($"{board.Provider}:{board.Token.ToLowerInvariant()}", (board.Provider, board.Token, company.Trim()));
            }
        }

        var added = 0;
        foreach (var (key, board) in found)
        {
            if (existing.Contains(key) || !_boards.ContainsKey(board.Provider))
            {
                continue;
            }

            await _repository.AddBoardAsync(JobFetchBoard.Create(userId, board.Provider, board.Token, board.Company, origin), cancellationToken);
            added++;
        }

        if (added > 0)
        {
            await _repository.SaveChangesAsync(cancellationToken);
        }

        return (found.Count, added);
    }

    public async Task<FetchBoardDto> AddBoardAsync(Guid userId, FetchBoardAddRequest request, CancellationToken cancellationToken)
    {
        var text = (request.Url ?? string.Empty).Trim();
        var board = FetchKeys.Board(text.Contains("://") ? text : $"https://{text}")
            ?? throw new ValidationFailedException(
                "Paste a company board link, for example https://job-boards.greenhouse.io/acme, https://jobs.lever.co/acme or https://jobs.ashbyhq.com/acme.");
        var existing = await _repository.ListBoardsAsync(userId, cancellationToken);
        if (existing.FirstOrDefault(item => item.Provider == board.Provider && string.Equals(item.Token, board.Token, StringComparison.OrdinalIgnoreCase)) is { } duplicate)
        {
            duplicate.SetEnabled(true);
            await _repository.SaveChangesAsync(cancellationToken);
            return ToDto(duplicate);
        }

        var gateway = _boards[board.Provider];
        IReadOnlyList<FetchedJob> jobs;
        try
        {
            jobs = await gateway.ListAsync(board.Token, request.CompanyName?.Trim() ?? string.Empty, cancellationToken);
        }
        catch (JobBoardException exception) when (exception.NotFound)
        {
            throw new ValidationFailedException($"{FetchEngines.Name(board.Provider)} has no board called \"{board.Token}\".");
        }
        catch (Exception exception) when (exception is JobBoardException or HttpRequestException)
        {
            throw new ValidationFailedException($"Could not read that board right now: {exception.Message}");
        }

        var company = (request.CompanyName ?? string.Empty).Trim();
        if (company.Length == 0)
        {
            company = jobs.Select(job => job.Company).FirstOrDefault(name => name.Length > 0) ?? board.Token;
        }

        var entity = JobFetchBoard.Create(userId, board.Provider, board.Token, company, "manual");
        entity.RecordRead(DateTimeOffset.UtcNow, "ok", jobs.Count);
        await _repository.AddBoardAsync(entity, cancellationToken);
        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(entity);
    }

    public async Task<FetchBoardDto> UpdateBoardAsync(Guid userId, Guid boardId, FetchBoardUpdateRequest request, CancellationToken cancellationToken)
    {
        var board = await _repository.GetBoardAsync(userId, boardId, cancellationToken) ?? throw new NotFoundException("Board was not found.");
        board.SetEnabled(request.Enabled);
        await _repository.SaveChangesAsync(cancellationToken);
        return ToDto(board);
    }

    public async Task DeleteBoardAsync(Guid userId, Guid boardId, CancellationToken cancellationToken)
    {
        var board = await _repository.GetBoardAsync(userId, boardId, cancellationToken) ?? throw new NotFoundException("Board was not found.");
        _repository.RemoveBoard(board);
        await _repository.SaveChangesAsync(cancellationToken);
    }

    public const int MaxBulkBoards = 5000;

    /// <summary>Turns on, turns off or removes the given boards in one save. Unknown ids are ignored.</summary>
    public async Task<FetchBoardBulkResult> BulkBoardsAsync(Guid userId, FetchBoardBulkRequest request, CancellationToken cancellationToken)
    {
        var action = (request.Action ?? string.Empty).Trim().ToLowerInvariant();
        if (action is not ("enable" or "disable" or "delete"))
        {
            throw new ValidationFailedException("Choose turn on, turn off or remove.");
        }

        var ids = (request.BoardIds ?? []).ToHashSet();
        if (ids.Count == 0)
        {
            throw new ValidationFailedException("Select at least one board.");
        }

        if (ids.Count > MaxBulkBoards)
        {
            throw new ValidationFailedException($"Select at most {MaxBulkBoards:N0} boards at once.");
        }

        var changed = 0;
        foreach (var board in (await _repository.ListBoardsAsync(userId, cancellationToken)).Where(board => ids.Contains(board.Id)))
        {
            switch (action)
            {
                case "delete":
                    _repository.RemoveBoard(board);
                    changed++;
                    break;
                case "enable" when !board.Enabled:
                case "disable" when board.Enabled:
                    board.SetEnabled(action == "enable");
                    changed++;
                    break;
            }
        }

        await _repository.SaveChangesAsync(cancellationToken);
        return new FetchBoardBulkResult(changed, await ListBoardsAsync(userId, cancellationToken));
    }

    private FetchBoardDto ToDto(JobFetchBoard board) => new(
        board.Id,
        board.Provider,
        board.Token,
        board.CompanyName,
        board.Origin,
        board.Enabled,
        board.LastCheckedAt,
        board.LastStatus,
        board.LastJobCount,
        _boards.TryGetValue(board.Provider, out var gateway) ? gateway.BoardUrl(board.Token) : string.Empty,
        BoardRegions.Parse(board.RemoteRegions));

    // ---------------------------------------------------------------- runs

    public async Task<IReadOnlyList<FetchRunDto>> ListRunsAsync(Guid userId, Guid? feedId, int limit, CancellationToken cancellationToken)
    {
        var runs = await _repository.ListRunsAsync(userId, feedId, DateTimeOffset.UtcNow.AddDays(-60), Math.Clamp(limit, 1, 200), cancellationToken);
        return runs.Select(ToDto).ToArray();
    }

    public static FetchRunDto ToDto(JobFetchRun run) => new(
        run.Id,
        run.FeedId,
        run.FeedName,
        run.StartedAt,
        run.FinishedAt,
        run.Trigger,
        run.Status,
        run.Read,
        run.Added,
        run.AlreadyThere,
        run.Filtered,
        Parse<Dictionary<string, int>>(run.ReasonsJson) ?? [],
        Parse<List<FetchRunEngineDto>>(run.EnginesJson) ?? [],
        Parse<List<FetchSampleDto>>(run.SamplesJson) ?? [],
        run.Message);

    private static T? Parse<T>(string json) where T : class
    {
        try
        {
            return JsonSerializer.Deserialize<T>(json, Json);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    /// <summary>Runs one queued feed run. Called by the background worker.</summary>
    public async Task ExecuteAsync(FetchRunRequest request, CancellationToken stoppingToken)
    {
        var progress = _runs.Get(request.FeedId) ?? new FetchRunProgress(request.UserId, "manual");
        if (progress.StopRequested)
        {
            return; // Stopped while it was still waiting in the queue.
        }

        // Stops on server shutdown or when the user presses Stop.
        using var linked = CancellationTokenSource.CreateLinkedTokenSource(stoppingToken, progress.Cancellation.Token);
        var cancellationToken = linked.Token;
        var feed = await _repository.GetFeedAsync(request.UserId, request.FeedId, cancellationToken);
        if (feed is null || !feed.HasTarget)
        {
            return;
        }

        var preset = await _repository.GetPresetAsync(request.UserId, feed.PresetId, cancellationToken);
        var filter = new FetchJobFilter(FetchPresetFilters.FromJson(preset?.FiltersJson), DateTimeOffset.UtcNow);
        var preview = progress.IsPreview;
        var startedAt = DateTimeOffset.UtcNow;
        var target = feed.RunTarget();
        var carried = target - feed.MaxNewJobs;
        progress.Target = target;
        var engines = FeedEngineSettings.ListFromJson(feed.EnginesJson).Where(engine => engine.Enabled).ToArray();
        var engineProgress = engines.Select(engine => (Settings: engine, Progress: progress.AddEngine(engine.Engine))).ToArray();
        var location = feed.LocationName;
        FetchRunPipeline? pipeline = null;
        string status;
        string message;
        try
        {
            (pipeline, location) = await OpenPipelineAsync(request.UserId, feed, filter, progress, preview, cancellationToken);
            foreach (var (settings, engineState) in engineProgress)
            {
                if (pipeline.IsFull)
                {
                    engineState.Status = "skipped";
                    engineState.AddNote("The feed already had enough new jobs.");
                    continue;
                }

                if (!_engines.TryGetValue(settings.Engine, out var engine))
                {
                    engineState.Status = "skipped";
                    engineState.AddNote("This engine is not available.");
                    continue;
                }

                progress.CurrentEngine = settings.Engine;
                engineState.Status = "running";
                var context = new FetchEngineContext(request.UserId, feed, settings, pipeline, progress, engineState);
                try
                {
                    await engine.RunAsync(context, cancellationToken);
                }
                catch (JobrightSessionExpiredException)
                {
                    engineState.Status = "expired";
                    engineState.AddNote("The jobright session expired. Paste a fresh one under Automation → Sources → Engines.");
                }
                catch (JobrightRequestException exception)
                {
                    engineState.Status = exception.Limited ? "limited" : "failed";
                    engineState.AddNote(exception.Limited ? "jobright is not answering right now (too many requests)." : exception.Message);
                }
                catch (JobBoardException exception)
                {
                    engineState.Status = exception.Limited ? "limited" : "failed";
                    engineState.AddNote(exception.Message);
                }
                catch (HttpRequestException exception)
                {
                    engineState.Status = "failed";
                    engineState.AddNote($"Could not reach {FetchEngines.Name(settings.Engine)}: {exception.Message}");
                }
                catch (TaskCanceledException) when (!cancellationToken.IsCancellationRequested)
                {
                    engineState.Status = "failed";
                    engineState.AddNote($"{FetchEngines.Name(settings.Engine)} took too long to answer.");
                }

                if (engineState.Status == "running")
                {
                    engineState.Status = "ok";
                }

                await pipeline.FlushAsync(cancellationToken);
            }

            progress.CurrentEngine = null;
            // Companies of accepted jobs that use Greenhouse, Lever or Ashby join the company directory.
            var learned = 0;
            if (!preview && feed.LearnCompanies)
            {
                (_, learned) = await AddBoardsFromLinksAsync(
                    request.UserId,
                    pipeline.Accepted.Select(job => (job.Link, job.Company)),
                    "learned",
                    cancellationToken);
            }

            var states = engineProgress.Select(item => item.Progress).ToArray();
            var ran = states.Where(state => state.Status != "skipped").ToArray();
            status = ran.Length == 0
                ? "failed"
                : ran.All(state => state.Status is "failed" or "expired" or "limited")
                    ? (states.Any(state => state.Status == "expired") && ran.Length == 1 ? "expired" : "failed")
                    : ran.Any(state => state.Status is "failed" or "expired" or "limited") ? "partial" : "ok";
            message = Summary(progress, pipeline.Count, location, carried, feed.MaxNewJobs, states, preview)
                + (learned > 0 ? $" Added {learned} compan{(learned == 1 ? "y" : "ies")} from these jobs to the company directory." : string.Empty);
        }
        catch (OperationCanceledException) when (progress.StopRequested && !stoppingToken.IsCancellationRequested)
        {
            // Stopped by the user: keep the jobs already accepted (a preview only lists them).
            var saveError = string.Empty;
            if (!preview && pipeline is not null)
            {
                try
                {
                    await pipeline.FlushAsync(stoppingToken);
                }
                catch (Exception exception) when (exception is not OperationCanceledException)
                {
                    saveError = $" The last jobs found could not be saved: {exception.Message}";
                }
            }

            var kept = preview ? pipeline?.Count ?? 0 : pipeline?.Saved ?? 0;
            foreach (var engineState in engineProgress.Select(item => item.Progress).Where(state => state.Status is "running" or "waiting"))
            {
                engineState.Status = "cancelled";
            }

            progress.CurrentEngine = null;
            status = "cancelled";
            message = preview
                ? $"Preview stopped by you. {kept} matching job(s) found before it stopped."
                : kept > 0 ? $"Stopped by you. {kept} job(s) were added to the sheet before it stopped." : "Stopped by you before any job was added.";
            message += saveError;
            await FinishAsync(request.UserId, feed, progress, startedAt, target, kept, status, message, pipeline, engineProgress.Select(item => item.Progress).ToArray());
            return;
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
            var saved = pipeline?.Saved ?? 0;
            status = saved > 0 ? "partial" : "failed";
            message = saved > 0
                ? $"Stopped because the server restarted. {saved} job(s) were already added to the sheet."
                : "Stopped because the server restarted.";
            await FinishAsync(request.UserId, feed, progress, startedAt, target, saved, status, message, pipeline, engineProgress.Select(item => item.Progress).ToArray());
            throw;
        }
        catch (Exception exception) when (exception is GoogleOAuthException or ValidationFailedException or NotFoundException)
        {
            var saved = pipeline?.Saved ?? 0;
            status = saved > 0 ? "partial" : "failed";
            message = saved > 0 ? $"{saved} job(s) were added, then the run stopped: {exception.Message}" : exception.Message;
        }

        await FinishAsync(
            request.UserId,
            feed,
            progress,
            startedAt,
            target,
            preview ? pipeline?.Count ?? 0 : pipeline?.Saved ?? 0,
            status,
            message,
            pipeline,
            engineProgress.Select(item => item.Progress).ToArray());
    }

    private async Task<(FetchRunPipeline Pipeline, string Location)> OpenPipelineAsync(
        Guid userId,
        JobFetchFeed feed,
        FetchJobFilter filter,
        FetchRunProgress progress,
        bool preview,
        CancellationToken cancellationToken)
    {
        progress.Message = "Opening the source sheet";
        var source = await RequireSourceAsync(userId, feed.SourceId!.Value, cancellationToken);
        var access = await _tokens.GetSheetAccessAsync(userId, cancellationToken);
        var tabs = await _sheets.ListSheetsAsync(access.AccessToken, source.SpreadsheetId, cancellationToken);
        var tab = tabs.FirstOrDefault(item => item.SheetId == feed.LocationSheetId)
            ?? throw new NotFoundException($"The location tab \"{feed.LocationName}\" no longer exists on {source.Title}. Choose another tab.");
        if (!string.Equals(tab.Name, feed.LocationName, StringComparison.Ordinal))
        {
            feed.RenameLocation(tab.Name);
        }

        var location = $"{source.Title} · {tab.Name}";
        if (!preview)
        {
            // Make sure the tab has the Added column before writing a fifth value per row.
            await _sheets.StampSourceRowsAsync(access.AccessToken, source.SpreadsheetId, tab.Name, DateTimeOffset.UtcNow, cancellationToken);
        }

        var existing = await _sheets.ReadListingSheetRowsAsync(access.AccessToken, source.SpreadsheetId, tab.Name, cancellationToken);
        var companies = new List<string>();
        if (filter.OnePerCompany)
        {
            foreach (var row in await _sheets.ReadSourceCompaniesAsync(access.AccessToken, source.SpreadsheetId, tab.Name, cancellationToken))
            {
                if (filter.CountsForOnePerCompany(row.AddedAt))
                {
                    companies.Add(FetchKeys.CompanyKey(row.Company));
                }
            }
        }

        HashSet<string> history;
        if (filter.RememberChecked)
        {
            progress.Message = "Loading fetch history";
            if (!preview)
            {
                await _repository.DeleteHistoryAsync(feed.Id, DateTimeOffset.UtcNow.AddDays(-filter.RememberDays), cancellationToken);
            }

            history = await _repository.ListHistoryKeysAsync(feed.Id, cancellationToken);
        }
        else
        {
            history = new HashSet<string>(StringComparer.Ordinal);
        }

        Func<IReadOnlyList<FetchedJob>, CancellationToken, Task> write = preview
            ? (_, _) => Task.CompletedTask
            : async (batch, token) =>
            {
                progress.Message = $"Adding {batch.Count} job(s) to {location}";
                await _sheets.AppendSourceRowsAsync(
                    access.AccessToken,
                    source.SpreadsheetId,
                    tab.Name,
                    batch.Select(job => new JobListingRow(job.Company, job.Position, job.Link, job.Jd)).ToArray(),
                    DateTimeOffset.UtcNow,
                    token);
                // Kept for statistics (fetch history may be pruned after a few days).
                var addedAt = DateTimeOffset.UtcNow;
                await _repository.AddAddedJobsAsync(
                    batch.Select(job =>
                    {
                        var board = FetchKeys.Board(job.Link);
                        return JobFetchAddedJob.Create(
                            userId,
                            feed.Id,
                            job.Engine,
                            job.Company.Trim(),
                            FetchKeys.CompanyKey(job.Company),
                            board?.Provider ?? string.Empty,
                            board?.Token.ToLowerInvariant() ?? string.Empty,
                            addedAt);
                    }).ToArray(),
                    token);
            };
        Func<IReadOnlyList<string>, CancellationToken, Task> remember = preview || !filter.RememberChecked
            ? (_, _) => Task.CompletedTask
            : (keys, token) => _repository.AddHistoryAsync(userId, feed.Id, keys, DateTimeOffset.UtcNow, token);

        var pipeline = new FetchRunPipeline(filter, progress, existing.Select(row => row.Listing), companies, history, write, remember);
        return (pipeline, location);
    }

    private static string Summary(
        FetchRunProgress progress,
        int added,
        string location,
        int carried,
        int maxNewJobs,
        IReadOnlyList<FetchEngineProgress> engines,
        bool preview)
    {
        var perEngine = string.Join(", ", engines.Where(engine => engine.Added > 0).Select(engine => $"{FetchEngines.Name(engine.Engine)} {engine.Added}"));
        var head = preview
            ? $"Preview: {added} job(s) would be added to {location}{(perEngine.Length > 0 ? $" ({perEngine})" : string.Empty)}. Nothing was written."
            : added == 0
                ? $"No new jobs added to {location}."
                : $"Added {added} new job(s) to {location}{(perEngine.Length > 0 ? $" ({perEngine})" : string.Empty)}.";
        var counts = $" Read {progress.Read}, {progress.Skipped} already there"
            + (progress.Checked > 0 ? $", {progress.Checked} added before (row since removed)" : string.Empty)
            + (progress.Filtered > 0 ? $", {progress.Filtered} filtered out ({progress.ReasonSummary()})." : ".");
        var notes = string.Join(" ", engines
            .Where(engine => engine.Note.Length > 0 || engine.Status is not "ok")
            .Select(engine => $"{FetchEngines.Name(engine.Engine)}{(engine.Status is "ok" ? string.Empty : $" ({engine.Status})")}: {engine.Note}".Trim()));
        var catchUp = carried > 0 ? $" Catch-up: this run could add {maxNewJobs + carried} ({maxNewJobs} + {carried} short from earlier runs)." : string.Empty;
        return $"{head}{counts}{(notes.Length > 0 ? $" {notes}" : string.Empty)}{catchUp}";
    }

    private async Task FinishAsync(
        Guid userId,
        JobFetchFeed feed,
        FetchRunProgress progress,
        DateTimeOffset startedAt,
        int target,
        int added,
        string status,
        string message,
        FetchRunPipeline? pipeline,
        IReadOnlyList<FetchEngineProgress> engines)
    {
        var preview = progress.IsPreview;
        if (!preview)
        {
            feed.RecordRun(startedAt, status, message, progress.Read, added, progress.Skipped);
            feed.SettleCarryOver(target, added);
            await _repository.SaveChangesAsync(CancellationToken.None);
        }

        var samples = preview && pipeline is not null
            ? pipeline.Accepted.Take(FetchRunPipeline.MaxSamples).Select(job => new FetchSampleDto(
                job.Engine,
                job.Company,
                job.Position,
                job.Link,
                job.Facts.Location?.Text ?? string.Empty,
                job.Facts.PublishedAt)).ToArray()
            : [];
        var engineRows = engines.Select(engine => new FetchRunEngineDto(
            engine.Engine, engine.Status, engine.Note, engine.Read, engine.Added, engine.Skipped, engine.Filtered, engine.Checked)).ToArray();
        await _repository.AddRunAsync(
            JobFetchRun.Create(
                userId,
                feed.Id,
                feed.Name,
                startedAt,
                DateTimeOffset.UtcNow,
                progress.Trigger,
                status,
                progress.Read,
                added,
                progress.Skipped,
                progress.Filtered,
                JsonSerializer.Serialize(progress.ReasonCounts(), Json),
                JsonSerializer.Serialize(engineRows, Json),
                JsonSerializer.Serialize(samples, Json),
                message),
            CancellationToken.None);

        if (preview)
        {
            return;
        }

        var who = progress.Trigger == "schedule" ? "scheduled" : "manual";
        var what = status switch
        {
            "ok" => added == 1 ? "added 1 job" : $"added {added} jobs",
            "partial" => $"some engines stopped early, added {added}",
            "expired" => "jobright session expired",
            _ => "failed",
        };
        var action = status == "ok" ? "job-fetch" : $"job-fetch-{status}";
        await _activity.WriteAsync(userId, "sources", action, $"{feed.Name} ({who}): {what}", message, CancellationToken.None);
    }
}
