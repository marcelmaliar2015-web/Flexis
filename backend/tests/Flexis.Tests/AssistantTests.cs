using System.Reflection;
using System.Text.Json;
using Flexis.Application.Ai;
using Flexis.Application.Assistant;
using Flexis.Application.Google;
using Flexis.Application.Groups;
using Flexis.Domain.Ai;
using Flexis.Domain.Assistant;
using Flexis.Domain.Groups;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

namespace Flexis.Tests;

public sealed class AssistantQueryParserTests
{
    [Theory]
    [InlineData("FX-00123", 123)]
    [InlineData("fx123", 123)]
    [InlineData("FX 42", 42)]
    [InlineData("#7", 7)]
    [InlineData("id:FX-00009", 9)]
    public void Job_ids_search_the_id(string input, int expected)
    {
        var query = AssistantQueryParser.Parse(input);
        Assert.Equal("id", query.Kind);
        Assert.Equal(expected, query.IdNumber);
        Assert.Null(query.Text);
    }

    [Theory]
    [InlineData("https://boards.greenhouse.io/stripe/jobs/123")]
    [InlineData("www.linkedin.com/jobs/view/42")]
    [InlineData("jobs.lever.co/acme/abc-123")]
    public void Links_search_the_link_field(string input)
    {
        var query = AssistantQueryParser.Parse(input);
        Assert.Equal("link", query.Kind);
        Assert.Equal(input, query.Link);
    }

    [Fact]
    public void Free_text_with_field_filters()
    {
        var query = AssistantQueryParser.Parse("  senior backend   company:\"Acme Pay\" status:Applied source:archive ");
        Assert.Equal("text", query.Kind);
        Assert.Equal("senior backend", query.Text);
        Assert.Equal("Acme Pay", query.Company);
        Assert.Equal("Applied", query.Status);
        Assert.Equal("archive", query.Source);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    [InlineData(null)]
    public void Empty_input_is_empty(string? input)
    {
        Assert.True(AssistantQueryParser.Parse(input).IsEmpty);
    }

    [Fact]
    public void Plain_words_and_numbers_are_text()
    {
        Assert.Equal("text", AssistantQueryParser.Parse("stripe").Kind);
        Assert.Equal("text", AssistantQueryParser.Parse("2024 roles").Kind);
    }
}

public sealed class AssistantSearchTests
{
    [Fact]
    public void Company_text_ranks_the_company_first()
    {
        var snapshot = Fixtures.Snapshot();
        var outcome = AssistantJobSearch.Search(snapshot, AssistantQueryParser.Parse("stripe"), new AssistantSearchFilters(), 10);
        Assert.NotEmpty(outcome.Hits);
        Assert.Equal("Stripe", outcome.Hits[0].CompanyName);
        Assert.Equal(1, outcome.Hits[0].Rank);
    }

    [Fact]
    public void Id_search_finds_the_job()
    {
        var outcome = AssistantJobSearch.Search(Fixtures.Snapshot(), AssistantQueryParser.Parse("FX-00002"), new AssistantSearchFilters(), 10);
        var hit = Assert.Single(outcome.Hits);
        Assert.Equal("FX-00002", hit.ListingId);
    }

    [Fact]
    public void Filters_apply()
    {
        var snapshot = Fixtures.Snapshot();
        var applied = AssistantJobSearch.Search(snapshot, AssistantParsedQuery.Empty, new AssistantSearchFilters(Status: "applied"), 50);
        Assert.All(applied.Hits, hit => Assert.Equal("Applied", hit.Status));
        var baseOnly = AssistantJobSearch.Search(snapshot, AssistantParsedQuery.Empty, new AssistantSearchFilters(Source: "search-base"), 50);
        Assert.All(baseOnly.Hits, hit => Assert.Equal("search-base", hit.Source));
        Assert.NotEmpty(baseOnly.Hits);
    }

    [Fact]
    public void Limit_caps_hits_but_total_counts_all()
    {
        var outcome = AssistantJobSearch.Search(Fixtures.Snapshot(extra: 80), AssistantQueryParser.Parse("engineer"), new AssistantSearchFilters(), 500);
        Assert.Equal(AssistantJobSearch.MaxLimit, outcome.Hits.Count);
        Assert.True(outcome.Total > outcome.Hits.Count);
    }
}

public sealed class AssistantToolTests
{
    private static AssistantToolExecutor Executor(
        AccessLevel jobs = AccessLevel.View,
        AccessLevel statistics = AccessLevel.Hidden,
        int maxResults = 5,
        int extra = 60) =>
        new(new Fixtures.JobSource(Fixtures.Snapshot(extra)), new AssistantToolContext(
            Fixtures.GroupId,
            new Dictionary<PermissionArea, AccessLevel>
            {
                [PermissionArea.JobApplication] = jobs,
                [PermissionArea.Statistics] = statistics
            },
            TimeZoneInfo.Utc,
            maxResults,
            Fixtures.Now));

    private static AssistantToolCall Call(string name, object input) =>
        new($"call_{Guid.NewGuid():N}", name, JsonSerializer.SerializeToElement(input));

    [Fact]
    public async Task Tools_need_job_application_view()
    {
        var executor = Executor(jobs: AccessLevel.Hidden);
        var search = await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { query = "stripe" }), default);
        Assert.True(search.Output.IsError);
        Assert.Contains("PERMISSION_DENIED", search.Output.Content);
        Assert.Null(search.Results);

        var job = await executor.ExecuteAsync(Call(AssistantTools.GetJob, new { listing_id = "FX-00001" }), default);
        Assert.True(job.Output.IsError);
        Assert.Equal(0, executor.CardCount);
    }

    [Fact]
    public async Task Stats_allowed_with_statistics_view_only()
    {
        var executor = Executor(jobs: AccessLevel.Hidden, statistics: AccessLevel.View);
        var stats = await executor.ExecuteAsync(Call(AssistantTools.JobStats, new { period = "30d" }), default);
        Assert.False(stats.Output.IsError);
        Assert.Equal("stats", stats.Results!.Kind);
        Assert.Equal(2, stats.Results.Stats!.Total);
    }

    [Fact]
    public async Task Search_results_are_capped_by_max_results()
    {
        var executor = Executor(maxResults: 5);
        var result = await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { query = "engineer", limit = 50 }), default);
        Assert.False(result.Output.IsError);
        Assert.Equal(5, result.Results!.Cards.Count);
        Assert.True(result.Results.Total > 5);
        Assert.Equal([1, 2, 3, 4, 5], result.Results.Cards.Select(card => card.Ref));
    }

    [Fact]
    public async Task Answer_wide_card_budget_is_enforced()
    {
        var executor = Executor(maxResults: 20, extra: 200);
        var errors = 0;
        for (var i = 0; i < AssistantToolExecutor.MaxToolCallsPerAnswer; i++)
        {
            var result = await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { query = "engineer" }), default);
            errors += result.Output.IsError ? 1 : 0;
        }

        Assert.Equal(AssistantToolExecutor.MaxCardsPerAnswer, executor.CardCount);
        Assert.True(errors > 0);
        var over = await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { query = "engineer" }), default);
        Assert.True(over.Output.IsError);
    }

    [Fact]
    public async Task Model_sees_no_links_or_contact_data()
    {
        var executor = Executor();
        var result = await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { company = "Stripe" }), default);
        var content = result.Output.Content;
        Assert.DoesNotContain("http", content, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("recruiter@stripe.com", content);
        Assert.DoesNotContain("555", content);
        using var document = JsonDocument.Parse(content);
        foreach (var job in document.RootElement.GetProperty("jobs").EnumerateArray())
        {
            if (job.TryGetProperty("jd_excerpt", out var jd))
            {
                Assert.True(jd.GetString()!.Length <= AssistantToolExecutor.JdExcerptLength);
            }
        }

        // The cards (UI only) keep the links.
        Assert.StartsWith("https://", result.Results!.Cards[0].Job.Link);
        Assert.Contains(result.Results.Cards[0].Job.Link, executor.AllowedUrls);
    }

    [Fact]
    public async Task Invalid_input_is_reported_to_the_model()
    {
        var executor = Executor();
        var bad = await executor.ExecuteAsync(Call(AssistantTools.JobStats, new { period = "forever" }), default);
        Assert.True(bad.Output.IsError);
        Assert.StartsWith("INVALID_INPUT", bad.Output.Content);
        var notObject = await executor.ExecuteAsync(new AssistantToolCall("x", AssistantTools.SearchJobs, JsonSerializer.SerializeToElement("{\"query\": \"str")), default);
        Assert.True(notObject.Output.IsError);
    }

    [Fact]
    public async Task Get_job_by_ref_and_id_returns_timeline()
    {
        var executor = Executor();
        await executor.ExecuteAsync(Call(AssistantTools.SearchJobs, new { company = "Stripe" }), default);
        var byRef = await executor.ExecuteAsync(Call(AssistantTools.GetJob, new { @ref = 1 }), default);
        Assert.Equal("detail", byRef.Results!.Kind);
        Assert.NotEmpty(byRef.Results.Cards[0].Timeline!);
        var byId = await executor.ExecuteAsync(Call(AssistantTools.GetJob, new { listing_id = "FX-00001" }), default);
        Assert.Equal("Stripe", byId.Results!.Cards[0].Job.CompanyName);
    }
}

public sealed class AssistantLinkTests
{
    private static readonly IReadOnlySet<string> Allowed = new HashSet<string> { "https://jobs.example.com/1" };

    [Theory]
    [InlineData("Apply at https://evil.example/phish now.", "Apply at (link removed) now.")]
    [InlineData("See [the posting](https://evil.example/x).", "See the posting.")]
    [InlineData("[click](javascript:alert(1))", "click")]
    [InlineData("Go to www.evil.example/path.", "Go to (link removed).")]
    [InlineData("Kept: https://jobs.example.com/1.", "Kept: https://jobs.example.com/1.")]
    [InlineData("<a href=\"https://evil.example\">x</a>", "x</a>")]
    public void Sanitize_removes_links_not_from_tools(string input, string expected)
    {
        Assert.Equal(expected, AssistantLinks.Sanitize(input, Allowed));
    }

    [Fact]
    public void Streaming_guard_never_releases_partial_urls()
    {
        var guard = new AssistantStreamingLinkGuard(Allowed);
        var released = new List<string>();
        foreach (var piece in new[] { "You applied to **Stripe** [1]. Details: htt", "ps://evil.exa", "mple/a?b=1 and ", "[here](https://ev", "il.example) done [2]." })
        {
            released.Add(guard.Push(piece));
        }

        released.Add(guard.Flush());
        var text = string.Concat(released);
        Assert.DoesNotContain("evil", text);
        Assert.DoesNotContain(released, chunk => chunk.Contains("htt", StringComparison.Ordinal));
        Assert.Contains("[1]", text);
        Assert.Contains("[2]", text);
        Assert.Contains("here", text);
        Assert.Empty(AssistantLinks.FindUrls(text));
    }
}

public sealed class AssistantChatTests
{
    [Fact]
    public async Task Tool_loop_streams_cards_and_never_leaks_model_links()
    {
        var gateway = new FakeGateway(
            new AssistantModelTurn(string.Empty, [new AssistantToolCall("t1", AssistantTools.SearchJobs, JsonSerializer.SerializeToElement(new { company = "Stripe" }))], AssistantStopReasons.ToolUse, 100, 20),
            new AssistantModelTurn("Yes — you applied to **Stripe** [1]. Apply again at https://evil.example/x or [here](https://evil.example/y).", [], AssistantStopReasons.EndTurn, 300, 40));
        var (service, usage) = Fixtures.ChatService(gateway);
        var events = new List<AssistantStreamEvent>();

        await service.RunAsync(Fixtures.Caller(), Fixtures.Ask("Did I apply to Stripe?"), item => { events.Add(item); return Task.CompletedTask; }, default);

        Assert.DoesNotContain(events, item => item.Name == AssistantEventNames.Error);
        var names = events.Select(item => item.Name).Distinct().ToList();
        Assert.Equal([AssistantEventNames.Tool, AssistantEventNames.Results, AssistantEventNames.Delta, AssistantEventNames.Done], names);
        var answer = string.Concat(events.Select(item => item.Payload).OfType<AssistantDeltaEventDto>().Select(item => item.Text));
        Assert.Contains("[1]", answer);
        Assert.DoesNotContain("evil", answer);
        Assert.Empty(AssistantLinks.FindUrls(answer));
        var results = events.Select(item => item.Payload).OfType<AssistantResultsEventDto>().Single();
        Assert.Equal("Stripe", results.Cards[0].Job.CompanyName);
        var done = events.Select(item => item.Payload).OfType<AssistantDoneEventDto>().Single();
        Assert.Equal(2, done.ModelCalls);
        Assert.Equal(400, done.InputTokens);

        // One usage row per question, tagged for the per-member limit.
        var row = Assert.Single(usage.Rows);
        Assert.Equal(AssistantUsage.Feature, row.Feature);
        Assert.Contains(AssistantUsage.MemberTag(Fixtures.UserId), row.Subject);
        Assert.Equal(60, row.OutputTokens);
    }

    [Fact]
    public async Task Loop_stops_after_max_iterations()
    {
        var turn = new AssistantModelTurn(string.Empty, [new AssistantToolCall("t", AssistantTools.JobStats, JsonSerializer.SerializeToElement(new { period = "7d" }))], AssistantStopReasons.ToolUse, 10, 5);
        var gateway = new FakeGateway(Enumerable.Repeat(turn, 20).ToArray());
        var (service, _) = Fixtures.ChatService(gateway);
        var events = new List<AssistantStreamEvent>();
        await service.RunAsync(Fixtures.Caller(), Fixtures.Ask("How many?"), item => { events.Add(item); return Task.CompletedTask; }, default);
        Assert.Equal(AssistantChatService.MaxIterations, gateway.Calls);
        Assert.Contains(events, item => item.Name == AssistantEventNames.Done);
    }

    [Fact]
    public async Task Disabled_assistant_reports_an_error_without_calling_the_model()
    {
        var gateway = new FakeGateway();
        var (service, _) = Fixtures.ChatService(gateway, enabled: false);
        var events = new List<AssistantStreamEvent>();
        await service.RunAsync(Fixtures.Caller(), Fixtures.Ask("Hi"), item => { events.Add(item); return Task.CompletedTask; }, default);
        var error = Assert.IsType<AssistantErrorEventDto>(Assert.Single(events).Payload);
        Assert.Equal("disabled", error.Code);
        Assert.Equal(0, gateway.Calls);
    }

    [Fact]
    public async Task No_job_application_access_is_refused()
    {
        var gateway = new FakeGateway();
        var (service, _) = Fixtures.ChatService(gateway);
        var events = new List<AssistantStreamEvent>();
        var caller = Fixtures.Caller() with { Permissions = new Dictionary<PermissionArea, AccessLevel> { [PermissionArea.JobApplication] = AccessLevel.Hidden } };
        await service.RunAsync(caller, Fixtures.Ask("Hi"), item => { events.Add(item); return Task.CompletedTask; }, default);
        Assert.Equal("permission", Assert.IsType<AssistantErrorEventDto>(Assert.Single(events).Payload).Code);
        Assert.Equal(0, gateway.Calls);
    }

    [Fact]
    public async Task Refusal_becomes_a_plain_error()
    {
        var gateway = new FakeGateway(new AssistantModelTurn(string.Empty, [], AssistantStopReasons.Refusal, 5, 0));
        var (service, _) = Fixtures.ChatService(gateway);
        var events = new List<AssistantStreamEvent>();
        await service.RunAsync(Fixtures.Caller(), Fixtures.Ask("Hi"), item => { events.Add(item); return Task.CompletedTask; }, default);
        Assert.Equal("refusal", events.Select(item => item.Payload).OfType<AssistantErrorEventDto>().Single().Code);
    }

    [Fact]
    public void History_is_normalized()
    {
        var history = AssistantChatService.NormalizeHistory(new AssistantChatRequest(
        [
            new AssistantChatMessageDto("assistant", "Hello"),
            new AssistantChatMessageDto("user", "a"),
            new AssistantChatMessageDto("user", "b"),
            new AssistantChatMessageDto("system", "c")
        ]));
        var only = Assert.Single(history);
        Assert.Equal("user", only.Role);
        Assert.Equal("a\n\nb\n\nc", only.Content);
    }

    private sealed class FakeGateway(params AssistantModelTurn[] turns) : IAssistantModelGateway
    {
        private readonly AssistantModelTurn[] _turns = turns;

        public int Calls { get; private set; }

        public AiProvider Provider => AiProvider.Anthropic;

        public IAssistantModelSession Start(AssistantModelSessionOptions options)
        {
            Assert.Contains("[1]", options.SystemPrompt);
            Assert.Equal(3, options.Tools.Count);
            return new Session(this);
        }

        private sealed class Session(FakeGateway owner) : IAssistantModelSession
        {
            public async Task<AssistantModelTurn> NextAsync(Func<string, Task> onText, CancellationToken cancellationToken)
            {
                var turn = owner.Calls < owner._turns.Length ? owner._turns[owner.Calls] : throw new InvalidOperationException("No more turns.");
                owner.Calls++;
                // Stream the text in small, URL-splitting pieces.
                for (var i = 0; i < turn.Text.Length; i += 7)
                {
                    await onText(turn.Text.Substring(i, Math.Min(7, turn.Text.Length - i)));
                }

                return turn;
            }

            public void AddToolOutputs(IReadOnlyList<AssistantToolOutput> outputs)
            {
            }
        }
    }
}

internal static class Fixtures
{
    public static readonly Guid GroupId = Guid.Parse("11111111-1111-1111-1111-111111111111");
    public static readonly Guid UserId = Guid.Parse("22222222-2222-2222-2222-222222222222");
    public static readonly Guid ProfileId = Guid.Parse("33333333-3333-3333-3333-333333333333");
    public static readonly DateTimeOffset Now = new(2026, 12, 22, 12, 0, 0, TimeSpan.Zero);

    public static AssistantJobSnapshot Snapshot(int extra = 0)
    {
        var jobs = new List<AssistantJobRecord>
        {
            Job("Stripe", "Senior Backend Engineer", "Applied", "profile", 1, "Payments infra. Contact recruiter@stripe.com or +1 (555) 010-2030. https://stripe.com/apply", Now.AddDays(-3)),
            Job("Acme Pay", "Platform Engineer", "Interview", "profile", 2, "Kubernetes and Go.", Now.AddDays(-10)),
            Job("Globex", "Data Engineer", string.Empty, "search-base", null, "Spark pipelines.", null),
            Job("Initech", "Frontend Engineer", "Rejected", "archive", 4, "React.", Now.AddDays(-40))
        };
        for (var i = 0; i < extra; i++)
        {
            jobs.Add(Job($"Company {i}", $"Software Engineer {i}", i % 2 == 0 ? "Applied" : string.Empty, "profile", 100 + i, "Build things.", Now.AddDays(-i)));
        }

        var events = new List<AssistantStatusEvent>
        {
            new(ProfileId, "stripe|senior backend engineer", "Applied", Now.AddDays(-3)),
            new(ProfileId, "acme pay|platform engineer", "Applied", Now.AddDays(-9)),
            new(ProfileId, "acme pay|platform engineer", "Interview", Now.AddDays(-5))
        };
        return new AssistantJobSnapshot(jobs, events, [], ["Backend"], jobs.Count);
    }

    private static AssistantJobRecord Job(string company, string position, string status, string kind, int? id, string jd, DateTimeOffset? added) => new(
        kind == "search-base" ? null : ProfileId,
        kind == "search-base" ? string.Empty : "Backend",
        company,
        position,
        $"https://jobs.example.com/{company.ToLowerInvariant().Replace(' ', '-')}",
        jd,
        string.Empty,
        status,
        string.Empty,
        kind == "archive" ? "profile-archive:2025" : kind,
        kind,
        "https://docs.google.com/spreadsheets/d/x",
        $"{company.ToLowerInvariant()}|{position.ToLowerInvariant()}",
        id,
        id is { } number ? $"FX-{number:D5}" : string.Empty,
        id is null ? string.Empty : "https://drive.google.com/resume",
        added,
        added);

    public static AssistantCaller Caller() => new(
        GroupId,
        UserId,
        new Dictionary<PermissionArea, AccessLevel> { [PermissionArea.JobApplication] = AccessLevel.View });

    public static AssistantChatRequest Ask(string question) => new([new AssistantChatMessageDto("user", question)]);

    public static (AssistantChatService Service, UsageRepository Usage) ChatService(IAssistantModelGateway gateway, bool enabled = true)
    {
        var key = AiApiKey.Create(GroupId, "Team Claude", AiProvider.Anthropic, "sk-ant-api03-test-secret-value");
        var keys = new KeyRepository(key);
        var usage = new UsageRepository();
        var store = new InMemoryAssistantSettingsStore();
        var settings = AssistantGroupSettings.CreateDefault(GroupId);
        settings.Update(enabled, key.Id, string.Empty, AssistantAnswerStyle.Concise, 5, null, UserId, Now);
        store.SaveAsync(settings, default).GetAwaiter().GetResult();
        var keyStore = new AiKeyStore(keys, new PlainProtector());
        var service = new AssistantChatService(
            new AssistantSettingsService(store, keyStore),
            [gateway],
            new JobSource(Snapshot()),
            new AiDailyLimitService(keys, usage, NullProxy<IGroupRepository>.Create()),
            new AiUsageService(usage, keys, NullLogger<AiUsageService>.Instance),
            usage,
            NullLogger<AssistantChatService>.Instance);
        return (service, usage);
    }

    public sealed class JobSource(AssistantJobSnapshot snapshot) : IAssistantJobSource
    {
        public Task<AssistantJobSnapshot> LoadAsync(Guid groupId, CancellationToken cancellationToken) => Task.FromResult(snapshot);
    }

    private sealed class PlainProtector : IGoogleTokenProtector
    {
        public string Protect(string plaintext) => plaintext;

        public string Unprotect(string protectedText) => protectedText;
    }

    private sealed class KeyRepository(AiApiKey key) : IAiApiKeyRepository
    {
        public Task<IReadOnlyList<AiApiKey>> ListAsync(Guid userId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<AiApiKey>>(userId == key.UserId ? [key] : []);

        public Task<AiApiKey?> GetAsync(Guid userId, Guid id, CancellationToken cancellationToken) =>
            Task.FromResult(userId == key.UserId && id == key.Id ? key : null);

        public Task<bool> NameExistsAsync(Guid userId, string name, Guid? excludeId, CancellationToken cancellationToken) => Task.FromResult(false);

        public Task<IReadOnlyList<AiApiKeyUsage>> ListUsagesAsync(Guid userId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<AiApiKeyUsage>>([]);

        public Task AddAsync(AiApiKey item, CancellationToken cancellationToken) => Task.CompletedTask;

        public void Remove(AiApiKey item)
        {
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;
    }

    public sealed class UsageRepository : IAiUsageRepository
    {
        public List<AiUsageEvent> Rows { get; } = [];

        public Task AddAsync(AiUsageEvent item, CancellationToken cancellationToken)
        {
            Rows.Add(item);
            return Task.CompletedTask;
        }

        public Task SaveChangesAsync(CancellationToken cancellationToken) => Task.CompletedTask;

        public Task<IReadOnlyList<AiUsageSlim>> ListSlimAsync(Guid userId, AiUsageFilter filter, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<AiUsageSlim>>([]);

        public Task<AiUsageTotalsDto> TotalsAsync(Guid userId, AiUsageFilter filter, DateTimeOffset? since, CancellationToken cancellationToken)
        {
            var rows = Rows.Where(row => (filter.Feature is null || row.Feature == filter.Feature)
                && (filter.Query is null || row.Subject.Contains(filter.Query, StringComparison.OrdinalIgnoreCase))).ToList();
            return Task.FromResult(new AiUsageTotalsDto(rows.Sum(row => row.CostUsd), rows.Sum(row => row.Calls), rows.Sum(row => (long)row.InputTokens), rows.Sum(row => (long)row.OutputTokens)));
        }

        public Task<IReadOnlyDictionary<Guid, decimal>> SpendByKeySinceAsync(Guid userId, DateTimeOffset since, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyDictionary<Guid, decimal>>(new Dictionary<Guid, decimal>());

        public Task<DateTimeOffset?> FirstAtAsync(Guid userId, CancellationToken cancellationToken) => Task.FromResult<DateTimeOffset?>(null);

        public Task<IReadOnlyList<(Guid? Id, string Name, string Provider)>> ListKeysUsedAsync(Guid userId, CancellationToken cancellationToken) =>
            Task.FromResult<IReadOnlyList<(Guid? Id, string Name, string Provider)>>([]);

        public Task<(IReadOnlyList<AiUsageEvent> Items, int Total, AiUsageTotalsDto Totals)> PageAsync(
            Guid userId, AiUsageFilter filter, int page, int pageSize, CancellationToken cancellationToken) =>
            throw new NotSupportedException();
    }
}

/// <summary>Interface stand-in whose async methods return completed tasks with default results.</summary>
public class NullProxy<T> : DispatchProxy
    where T : class
{
    public static T Create() => DispatchProxy.Create<T, NullProxy<T>>();

    protected override object? Invoke(MethodInfo? targetMethod, object?[]? args)
    {
        var type = targetMethod!.ReturnType;
        if (type == typeof(Task))
        {
            return Task.CompletedTask;
        }

        if (type.IsGenericType && type.GetGenericTypeDefinition() == typeof(Task<>))
        {
            var inner = type.GetGenericArguments()[0];
            var value = inner.IsValueType ? Activator.CreateInstance(inner) : null;
            return typeof(Task).GetMethod(nameof(Task.FromResult))!.MakeGenericMethod(inner).Invoke(null, [value]);
        }

        return type == typeof(void) ? null : type.IsValueType ? Activator.CreateInstance(type) : null;
    }
}
