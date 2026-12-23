using System.Text.Json;
using Flexis.Application.Google;
using Flexis.Application.JobApplication.Fetch;
using Flexis.Infrastructure.JobBoards;
using Xunit;

namespace Flexis.Tests;

public sealed class JobFetchKeyTests
{
    [Theory]
    [InlineData("https://job-boards.greenhouse.io/acme/jobs/4012345", "greenhouse:4012345")]
    [InlineData("https://boards.greenhouse.io/acme/jobs/4012345?gh_src=abc", "greenhouse:4012345")]
    [InlineData("https://stripe.com/jobs/search?gh_jid=8138044", "greenhouse:8138044")]
    [InlineData("https://jobs.lever.co/palantir/6ED76CE8-4156-4b60-b120-403538bd66cd/apply", "lever:6ed76ce8-4156-4b60-b120-403538bd66cd")]
    [InlineData("https://jobs.ashbyhq.com/ramp/3ff6def4-63a5-4b36-b762-6e13c6f7f0c7/application", "ashby:3ff6def4-63a5-4b36-b762-6e13c6f7f0c7")]
    [InlineData("https://example.com/careers/123", null)]
    public void Canonical_key_matches_the_same_posting_across_link_shapes(string link, string? expected)
    {
        Assert.Equal(expected, FetchKeys.CanonicalKey(link));
    }

    [Fact]
    public void Link_key_drops_tracking_parameters_fragment_and_slash()
    {
        Assert.Equal(
            "https://himalayas.app/companies/acme/jobs/dev?team=core",
            FetchKeys.LinkKey("https://Himalayas.app/companies/acme/jobs/dev/?utm_source=api&team=core#apply"));
    }

    [Theory]
    [InlineData("Stripe, Inc.", "stripe")]
    [InlineData("Column Software, PBC", "column software")]
    [InlineData("Acme LLC", "acme")]
    [InlineData("Acme Co", "acme")]
    public void Company_key_drops_legal_suffixes(string company, string expected)
    {
        Assert.Equal(expected, FetchKeys.CompanyKey(company));
    }

    [Fact]
    public void Role_key_ignores_trailing_remote_markers()
    {
        Assert.Equal(
            FetchKeys.RoleKey("Acme", "Senior Engineer"),
            FetchKeys.RoleKey("Acme Inc.", "Senior Engineer (Remote)"));
        Assert.Equal(
            FetchKeys.RoleKey("Acme", "Senior Engineer"),
            FetchKeys.RoleKey("Acme", "Senior Engineer - Remote, US"));
        Assert.NotEqual(
            FetchKeys.RoleKey("Acme", "Senior Engineer (Payments)"),
            FetchKeys.RoleKey("Acme", "Senior Engineer (Billing)"));
    }

    [Theory]
    [InlineData("https://job-boards.greenhouse.io/acme/jobs/1", "greenhouse", "acme")]
    [InlineData("https://boards.greenhouse.io/embed/job_app?for=acme&token=1", "greenhouse", "acme")]
    [InlineData("https://jobs.lever.co/Palantir/6ed76ce8-4156-4b60-b120-403538bd66cd", "lever", "palantir")]
    [InlineData("https://jobs.ashbyhq.com/Acme%20Labs/3ff6def4-63a5-4b36-b762-6e13c6f7f0c7", "ashby", "Acme Labs")]
    public void Board_is_detected_from_a_posting_link(string link, string provider, string token)
    {
        Assert.Equal((provider, token), FetchKeys.Board(link));
    }

    [Fact]
    public void Board_is_not_detected_for_other_sites()
    {
        Assert.Null(FetchKeys.Board("https://www.linkedin.com/jobs/view/1"));
        Assert.Null(FetchKeys.Board("https://stripe.com/jobs/search?gh_jid=1"));
    }
}

public sealed class JobFetchLocationTests
{
    [Theory]
    [InlineData("Remote - US", "US")]
    [InlineData("Austin, TX", "US")]
    [InlineData("San Francisco, CA", "US")]
    [InlineData("Remote (United States)", "US")]
    [InlineData("São Paulo, Brazil", "BR")]
    [InlineData("Toronto, ON", "CA")]
    [InlineData("London, UK", "GB")]
    public void Resolves_countries(string text, string country)
    {
        Assert.Contains(country, FetchLocations.Resolve(text).Countries);
    }

    [Fact]
    public void Latam_and_americas_expand_to_latin_american_countries()
    {
        Assert.Contains("MX", FetchLocations.Resolve("Remote - LATAM").Countries);
        Assert.Contains("AR", FetchLocations.Resolve("Americas").Countries);
        Assert.DoesNotContain("US", FetchLocations.Resolve("Remote - LATAM").Countries);
    }

    [Fact]
    public void Worldwide_and_unspecified()
    {
        Assert.True(FetchLocations.Resolve("Remote - Anywhere").Worldwide);
        var plain = FetchLocations.Resolve("Remote");
        Assert.False(plain.Worldwide);
        Assert.Empty(plain.Countries);
    }

    [Fact]
    public void Lowercase_us_is_not_the_united_states()
    {
        Assert.Empty(FetchLocations.Resolve("Join us anywhere you like to work").Countries);
    }
}

public sealed class JobFetchTextTests
{
    [Fact]
    public void Detects_english_spanish_and_portuguese()
    {
        Assert.Equal("en", FetchText.GuessLanguage("We are looking for a senior engineer who will work with our team on the platform and help you grow."));
        Assert.Equal("es", FetchText.GuessLanguage("Buscamos un desarrollador con experiencia en el equipo de producto para trabajar con nuestra plataforma y los clientes."));
        Assert.Equal("pt", FetchText.GuessLanguage("Estamos procurando uma pessoa desenvolvedora com experiência para a nossa equipe, você vai trabalhar com o time de produto e não precisa de visto."));
        Assert.Equal(string.Empty, FetchText.GuessLanguage("Senior Engineer"));
    }

    [Theory]
    [InlineData("Desenvolvedor(a) Full Stack Pleno (PHP/ReactJS)", "We are looking for a developer who will work with our team.")]
    [InlineData("Ingeniero de Datos Senior", "We are looking for a data engineer who will work with our team.")]
    [InlineData("Senior Backend Developer",
        "Somos uma empresa de tecnologia e estamos procurando uma pessoa desenvolvedora para atuar no nosso time. Você vai trabalhar com o desenvolvimento de APIs, com foco em qualidade e performance. Requisitos: experiência com Node.js, conhecimento em AWS. Diferenciais: Kubernetes. Oferecemos trabalho remoto e benefícios.")]
    [InlineData("Senior Backend Developer",
        "We are hiring a backend developer to work on our platform with the team and you will be part of our product group. You are a great fit if you have experience with Node. "
        + "Somos uma empresa de tecnologia e estamos procurando uma pessoa desenvolvedora para atuar no nosso time. Você vai trabalhar com o desenvolvimento de APIs, com foco em qualidade. Requisitos: experiência com Node.js e conhecimento em AWS. Oferecemos trabalho remoto e benefícios.")]
    public void Portuguese_or_spanish_postings_are_not_english(string title, string jd)
    {
        Assert.False(FetchText.LooksEnglish(title, jd, null));
    }

    [Fact]
    public void English_posting_open_to_brazil_is_english()
    {
        Assert.True(FetchText.LooksEnglish(
            "Senior Software Engineer (Brazil, Remote)",
            "We are looking for a senior engineer to join our team in São Paulo or anywhere in Brazil. You will work with our platform team on the backend, and you will help us grow. "
            + "This is a remote role and we are an English-first company, e.g. all meetings are in English.",
            null));
    }

    [Fact]
    public void Stated_language_wins()
    {
        Assert.False(FetchText.LooksEnglish("Engineer", "We are hiring.", "es"));
        Assert.True(FetchText.LooksEnglish("Ingeniero", "", "en"));
    }

    [Theory]
    [InlineData("Candidates must be authorized to work in the U.S. without sponsorship.", false, false, true, true)]
    [InlineData("We are unable to sponsor visas for this role.", false, false, true, false)]
    [InlineData("Must hold an active TS/SCI clearance.", true, false, false, false)]
    [InlineData("U.S. citizenship is required for this position.", false, true, false, false)]
    [InlineData("We sponsor visas and welcome applicants worldwide.", false, false, false, false)]
    public void Infers_facts_from_the_posting(string text, bool clearance, bool citizen, bool noSponsor, bool workAuth)
    {
        Assert.Equal((clearance, citizen, noSponsor, workAuth), FetchText.InferFacts(text));
    }

    [Fact]
    public void Html_becomes_readable_text_and_jd_has_the_posted_line_statistics_reads()
    {
        var text = FetchText.HtmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;ul&gt;&lt;li&gt;One&lt;/li&gt;&lt;li&gt;Two&lt;/li&gt;&lt;/ul&gt;");
        Assert.Contains("Hello & welcome", text);
        Assert.Contains("- One", text);
        var posted = new DateTimeOffset(2026, 12, 23, 10, 5, 0, TimeSpan.Zero);
        var jd = FetchText.BuildJd([("Location", "Remote"), ("Posted", FetchText.PostedFact(posted))], text);
        Assert.Equal(posted, JobPosted.FromJd(jd));
    }
}

public sealed class JobFetchFilterTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);

    private static FetchedJob Job(
        string title = "Senior Software Engineer",
        string company = "Acme",
        string jd = "We are looking for an engineer to join our team and you will build things.",
        bool remote = true,
        FetchLocation? location = null,
        string engine = "greenhouse",
        string id = "1",
        string? link = null,
        double ageHours = 2,
        bool noSponsor = false,
        bool workAuth = false) =>
        new(engine, id, company, title, link ?? $"https://job-boards.greenhouse.io/acme/jobs/{id}", jd,
            new FetchedJobFacts(remote, Now.AddHours(-ageHours), [], false, false, workAuth, noSponsor, location));

    [Fact]
    public void United_states_preset_keeps_us_and_worldwide_and_drops_latam_only()
    {
        var filter = new FetchJobFilter(FetchPresetDefaults.UnitedStates, Now);
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Remote - US"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Anywhere"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Remote"))));
        Assert.Equal(FetchFilterReason.OutsideLocations, filter.Check(Job(location: FetchLocations.Resolve("Remote - Brazil"))));
        Assert.Equal(FetchFilterReason.NoH1b, filter.Check(Job(noSponsor: true, location: FetchLocations.Resolve("US"))));
    }

    [Fact]
    public void Board_regions_summarize_remote_jobs_only()
    {
        var regions = BoardRegions.Summarize(
        [
            Job(location: FetchLocations.Resolve("Remote - US")),
            Job(location: FetchLocations.Resolve("São Paulo, Brazil")),
            Job(location: FetchLocations.Resolve("Anywhere")),
            Job(location: FetchLocations.Resolve("Remote")),
            Job(remote: false, location: FetchLocations.Resolve("Mexico City")),
        ]);
        Assert.Equal("?,BR,US,WW", regions);
        Assert.Equal(string.Empty, BoardRegions.Summarize([Job(remote: false)]));
    }

    [Fact]
    public void Feeds_skip_boards_that_only_hire_elsewhere_until_the_daily_recheck()
    {
        var brazil = new FetchJobFilter(FetchPresetDefaults.LatinAmerica with { Locations = ["br"] }, Now);
        var us = new FetchJobFilter(FetchPresetDefaults.UnitedStates, Now);
        var anyWhere = new FetchJobFilter(FetchPresetDefaults.LatinAmerica with { Locations = [] }, Now);
        var hourAgo = Now.AddHours(-1);

        Assert.Equal("elsewhere", BoardRegions.SkipReason(hourAgo, "ok", 40, "US", brazil, Now));
        Assert.Null(BoardRegions.SkipReason(Now.AddHours(-25), "ok", 40, "US", brazil, Now));
        Assert.Null(BoardRegions.SkipReason(hourAgo, "ok", 40, "US", us, Now));
        Assert.Null(BoardRegions.SkipReason(hourAgo, "ok", 40, "MX,BR", brazil, Now));
        Assert.Null(BoardRegions.SkipReason(hourAgo, "ok", 40, "WW", brazil, Now));
        Assert.Equal("elsewhere", BoardRegions.SkipReason(hourAgo, "ok", 40, "?", brazil, Now)); // preset refuses unnamed locations
        Assert.Null(BoardRegions.SkipReason(hourAgo, "ok", 40, "?", us, Now));
        Assert.Null(BoardRegions.SkipReason(hourAgo, "ok", 40, "US", anyWhere, Now));
        Assert.Equal("empty", BoardRegions.SkipReason(hourAgo, "ok", 0, string.Empty, us, Now));
        Assert.Null(BoardRegions.SkipReason(Now.AddHours(-13), "ok", 0, string.Empty, us, Now));
        Assert.Null(BoardRegions.SkipReason(null, string.Empty, 0, string.Empty, brazil, Now));
        Assert.Null(BoardRegions.SkipReason(hourAgo, "error", 0, string.Empty, brazil, Now));
    }

    [Fact]
    public void Role_keywords_apply_to_every_engine_but_jobright()
    {
        var filter = new FetchJobFilter(FetchPresetDefaults.UnitedStates, Now);
        var us = FetchLocations.Resolve("Remote - US");
        Assert.Equal(FetchFilterReason.NotRole, filter.Check(Job(title: "Billing Coordinator", location: us)));
        Assert.Null(filter.Check(Job(title: "Site Reliability Engineer", location: us)));
        Assert.Null(filter.Check(Job(engine: "jobright", title: "Billing Coordinator", location: null)));
    }

    [Fact]
    public void Jobright_jobs_skip_the_location_rule()
    {
        var filter = new FetchJobFilter(FetchPresetDefaults.LatinAmerica, Now);
        Assert.Null(filter.Check(Job(engine: "jobright", location: null)));
    }

    [Fact]
    public void Latin_america_preset_wants_latam_or_worldwide_english_and_no_us_work_authorization()
    {
        var filter = new FetchJobFilter(FetchPresetDefaults.LatinAmerica, Now);
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Remote - LATAM"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Worldwide"))));
        Assert.Equal(FetchFilterReason.OutsideLocations, filter.Check(Job(location: FetchLocations.Resolve("Remote"))));
        Assert.Equal(FetchFilterReason.OutsideLocations, filter.Check(Job(location: FetchLocations.Resolve("Remote - US"))));
        Assert.Equal(FetchFilterReason.WorkAuth, filter.Check(Job(workAuth: true, location: FetchLocations.Resolve("Americas"))));
        Assert.Equal(
            FetchFilterReason.NotEnglish,
            filter.Check(Job(
                title: "Senior Developer",
                jd: "Buscamos un desarrollador con experiencia en el equipo de producto para trabajar con nuestra plataforma y los clientes.",
                location: FetchLocations.Resolve("Mexico"))));
        Assert.Equal(
            FetchFilterReason.JdWord,
            filter.Check(Job(jd: "You will work with our clients and you must be fluent in Spanish and English.", location: FetchLocations.Resolve("Colombia"))));
        Assert.Equal(FetchFilterReason.NotRemote, filter.Check(Job(remote: false, location: FetchLocations.Resolve("Mexico"))));
        Assert.Equal(FetchFilterReason.TooOld, filter.Check(Job(ageHours: 30, location: FetchLocations.Resolve("Mexico"))));
    }

    [Fact]
    public void Brazil_location_keeps_latam_jobs_open_to_brazil_and_drops_other_countries()
    {
        var filter = new FetchJobFilter(FetchPresetDefaults.LatinAmerica with { Locations = ["br"] }, Now);
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Latin America"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Brazil", "Mexico", "Argentina"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Americas"))));
        Assert.Null(filter.Check(Job(location: FetchLocations.Resolve("Worldwide"))));
        Assert.Equal(FetchFilterReason.OutsideLocations, filter.Check(Job(location: FetchLocations.Resolve("Mexico"))));
        Assert.Equal(FetchFilterReason.OutsideLocations, filter.Check(Job(location: FetchLocations.Resolve("Colombia", "Argentina"))));
    }

    [Fact]
    public void Presets_round_trip_through_json_and_validate()
    {
        var preset = FetchPresetDefaults.LatinAmerica;
        var back = FetchPresetFilters.FromJson(preset.ToJson()).Normalized();
        Assert.Equal(preset.Locations, back.Locations);
        Assert.Equal(preset.ExcludeJdWords, back.ExcludeJdWords);
        Assert.True(back.EnglishOnly);
        Assert.Throws<Flexis.Application.Common.ValidationFailedException>(() => (preset with { Locations = ["mars"] }).Normalized());
    }

    [Fact]
    public void Legacy_jobright_filter_json_reads_back_unchanged()
    {
        const string legacy = """{"sort":"recent","remoteOnly":true,"catchUpShortfall":true,"postedWithinHours":24,"excludeTitleWords":["Intern"],"skipNoH1b":true,"skipCitizenOnly":false,"advancedEnabled":true,"excludeCompanies":["Google"],"onePerCompany":true,"onePerCompanyDays":6,"rememberChecked":true,"rememberDays":3}""";
        var filters = FetchPresetFilters.FromJson(legacy);
        Assert.Equal(["Intern"], filters.ExcludeTitleWords);
        Assert.True(filters.SkipNoH1b);
        Assert.False(filters.SkipCitizenOnly);
        Assert.Equal(3, filters.RememberDays);
        Assert.Empty(filters.Locations);
    }

    [Fact]
    public void Pipeline_dedups_across_engines_tab_and_history_and_keeps_one_per_company()
    {
        var progress = new FetchRunProgress(Guid.NewGuid(), "preview") { Target = 10 };
        var filter = new FetchJobFilter(FetchPresetDefaults.UnitedStates, Now);
        var tab = new[] { new JobListingRow("Globex", "Data Engineer", "https://job-boards.greenhouse.io/globex/jobs/77", string.Empty) };
        var history = new HashSet<string>(StringComparer.Ordinal) { "lever:aaaaaaaa-0000-0000-0000-000000000000" };
        var pipeline = new FetchRunPipeline(filter, progress, tab, [], history, (_, _) => Task.CompletedTask, (_, _) => Task.CompletedTask);
        var jobright = progress.AddEngine("jobright");
        var greenhouse = progress.AddEngine("greenhouse");
        var lever = progress.AddEngine("lever");
        var us = FetchLocations.Resolve("Remote - US");

        // jobright finds a Greenhouse posting; Greenhouse later reads the same posting from a custom careers link.
        Assert.Equal(FetchOfferResult.Added, pipeline.Offer(Job(engine: "jobright", id: "j1", link: "https://boards.greenhouse.io/initech/jobs/555", company: "Initech", location: null), jobright));
        Assert.Equal(FetchOfferResult.AlreadyOnTab, pipeline.Offer(Job(engine: "greenhouse", id: "555", link: "https://initech.com/careers?id=555", company: "Initech, Inc.", location: us), greenhouse));

        // Already on the tab (same posting id, different link shape).
        Assert.Equal(FetchOfferResult.AlreadyOnTab, pipeline.Offer(Job(engine: "greenhouse", id: "77", link: "https://globex.com/jobs?gh_jid=77", company: "Globex", title: "Data Engineer II", location: us), greenhouse));

        // Added by an earlier run, row since removed.
        Assert.Equal(FetchOfferResult.AddedBefore, pipeline.Offer(Job(engine: "lever", id: "aaaaaaaa-0000-0000-0000-000000000000", link: "https://jobs.lever.co/x/aaaaaaaa-0000-0000-0000-000000000000", company: "Hooli", location: us), lever));

        // One per company within the run.
        Assert.Equal(FetchOfferResult.Filtered, pipeline.Offer(Job(engine: "greenhouse", id: "556", title: "Backend Engineer", company: "Initech", location: us), greenhouse));

        Assert.Equal(1, pipeline.Count);
        Assert.Equal(1, jobright.Added);
        Assert.Equal(2, greenhouse.Skipped);
        Assert.Equal(1, lever.Checked);
    }
}

public sealed class JobBoardParserTests
{
    [Fact]
    public void Himalayas_job_is_remote_with_restrictions_as_location()
    {
        using var doc = JsonDocument.Parse("""
        {"guid":"https://himalayas.app/companies/acme/jobs/dev","title":"Senior Developer","companyName":"Acme","pubDate":1798039403,
         "locationRestrictions":["Brazil","Mexico"],"description":"<p>We are hiring a developer to work with our team.</p>","employmentType":"Full Time",
         "seniority":["Senior"],"minSalary":50000,"maxSalary":70000,"currency":"USD","salaryPeriod":"year","applicationLink":"https://himalayas.app/companies/acme/jobs/dev?utm_source=api"}
        """);
        var job = HimalayasClient.ToJob(doc.RootElement)!;
        Assert.True(job.Facts.IsRemote);
        Assert.Contains("BR", job.Facts.Location!.Countries);
        Assert.Equal("https://himalayas.app/companies/acme/jobs/dev", job.Link);
        Assert.Contains("Salary: USD 50,000 – 70,000 / year", job.Jd);
        Assert.NotNull(JobPosted.FromJd(job.Jd));

        using var worldwide = JsonDocument.Parse("""{"guid":"g","title":"T","companyName":"C","pubDate":1798039403,"locationRestrictions":[]}""");
        Assert.True(HimalayasClient.ToJob(worldwide.RootElement)!.Facts.Location!.Worldwide);
    }

    [Fact]
    public void Greenhouse_light_and_detailed_jobs()
    {
        using var light = JsonDocument.Parse("""
        {"id":4012345,"title":"Platform Engineer","company_name":"Acme","location":{"name":"Remote - US"},
         "absolute_url":"https://job-boards.greenhouse.io/acme/jobs/4012345","first_published":"2026-12-22T09:00:00-05:00","language":"en"}
        """);
        var job = GreenhouseClient.ToJob(light.RootElement, "Acme", withContent: false)!;
        Assert.True(job.Facts.IsRemote);
        Assert.Equal("en", job.Facts.Language);
        Assert.Equal(new DateTimeOffset(2026, 12, 22, 14, 0, 0, TimeSpan.Zero), job.Facts.PublishedAt);
        Assert.Equal(string.Empty, job.Jd);

        using var full = JsonDocument.Parse("""
        {"id":4012345,"title":"Platform Engineer","location":{"name":"Remote - US"},"absolute_url":"https://acme.com/careers?gh_jid=4012345",
         "first_published":"2026-12-22T09:00:00-05:00","content":"&lt;p&gt;We cannot sponsor visas.&lt;/p&gt;","departments":[{"name":"Infra"}],"offices":[{"name":"US"}]}
        """);
        var detailed = GreenhouseClient.ToJob(full.RootElement, "Acme", withContent: true)!;
        Assert.True(detailed.Facts.NoSponsorship);
        Assert.Contains("Department: Infra", detailed.Jd);
        Assert.Equal("Acme", detailed.Company);

        // The careers-site link is replaced by Greenhouse's own page; dedup still sees the same job.
        var hosted = GreenhouseClient.ToJob(full.RootElement, "Acme", withContent: true, "acme")!;
        Assert.Equal("https://job-boards.greenhouse.io/embed/job_app?for=acme&token=4012345", hosted.Link);
        Assert.Contains("greenhouse:4012345", FetchKeys.LinkKeys(hosted.Link));
        Assert.Contains("greenhouse:4012345", FetchKeys.LinkKeys("https://acme.com/careers?gh_jid=4012345"));
        Assert.Equal(("greenhouse", "acme"), FetchKeys.Board(hosted.Link));
        Assert.Equal(
            "https://job-boards.greenhouse.io/acme/jobs/4012345",
            GreenhouseClient.ToJob(light.RootElement, "Acme", withContent: false, "acme")!.Link);
    }

    [Fact]
    public void Lever_uses_workplace_type_and_country_code()
    {
        using var doc = JsonDocument.Parse("""
        {"id":"6ED76CE8-4156-4b60-b120-403538bd66cd","text":"Engineer","workplaceType":"remote","country":"MX",
         "categories":{"location":"Remote","commitment":"Full-time","allLocations":["Remote"]},"createdAt":1786469891368,
         "hostedUrl":"https://jobs.lever.co/acme/6ed76ce8-4156-4b60-b120-403538bd66cd","descriptionPlain":"Join our team.",
         "lists":[{"text":"Requirements","content":"<li>Go</li>"}]}
        """);
        var job = LeverClient.ToJob(doc.RootElement, "Acme")!;
        Assert.True(job.Facts.IsRemote);
        Assert.Contains("MX", job.Facts.Location!.Countries);
        Assert.Contains("- Go", job.Jd);

        using var hybrid = JsonDocument.Parse("""{"id":"x","text":"Engineer","workplaceType":"hybrid","categories":{"location":"Remote friendly"}}""");
        Assert.False(LeverClient.ToJob(hybrid.RootElement, "Acme")!.Facts.IsRemote);
    }

    [Fact]
    public void Ashby_hybrid_is_not_remote_and_unlisted_jobs_are_skipped()
    {
        using var remote = JsonDocument.Parse("""
        {"id":"3FF6DEF4-63a5-4b36-b762-6e13c6f7f0c7","title":"Engineer","workplaceType":"Remote","isRemote":true,"location":"Remote",
         "secondaryLocations":[{"location":"Remote (Brazil)","address":{"postalAddress":{"addressCountry":"Brazil"}}}],
         "publishedAt":"2026-12-19T06:47:34.720+00:00","jobUrl":"https://jobs.ashbyhq.com/acme/3ff6def4-63a5-4b36-b762-6e13c6f7f0c7","descriptionPlain":"Hi"}
        """);
        var job = AshbyClient.ToJob(remote.RootElement, "Acme")!;
        Assert.True(job.Facts.IsRemote);
        Assert.Contains("BR", job.Facts.Location!.Countries);
        Assert.Equal("ashby:3ff6def4-63a5-4b36-b762-6e13c6f7f0c7", job.HistoryKey);

        using var hybrid = JsonDocument.Parse("""{"id":"h","title":"Engineer","workplaceType":"Hybrid","isRemote":true}""");
        Assert.False(AshbyClient.ToJob(hybrid.RootElement, "Acme")!.Facts.IsRemote);

        using var unlisted = JsonDocument.Parse("""{"id":"u","title":"Engineer","isListed":false}""");
        Assert.Null(AshbyClient.ToJob(unlisted.RootElement, "Acme"));
    }
}
