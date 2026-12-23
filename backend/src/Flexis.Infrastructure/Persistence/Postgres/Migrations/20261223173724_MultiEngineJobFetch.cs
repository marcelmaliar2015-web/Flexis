using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class MultiEngineJobFetch : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "job_fetch_boards",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Provider = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Token = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    CompanyName = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Origin = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Enabled = table.Column<bool>(type: "boolean", nullable: false),
                    LastCheckedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastStatus = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    LastJobCount = table.Column<int>(type: "integer", nullable: false),
                    FailureCount = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_boards", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_boards_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "job_fetch_presets",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Description = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    FiltersJson = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_presets", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_presets_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "job_fetch_feeds",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Enabled = table.Column<bool>(type: "boolean", nullable: false),
                    SourceId = table.Column<Guid>(type: "uuid", nullable: true),
                    LocationSheetId = table.Column<int>(type: "integer", nullable: true),
                    LocationName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    PresetId = table.Column<Guid>(type: "uuid", nullable: false),
                    EnginesJson = table.Column<string>(type: "text", nullable: false),
                    MaxNewJobs = table.Column<int>(type: "integer", nullable: false),
                    CatchUpShortfall = table.Column<bool>(type: "boolean", nullable: false),
                    CarryOverJobs = table.Column<int>(type: "integer", nullable: false),
                    IntervalHours = table.Column<int>(type: "integer", nullable: false),
                    LastRunAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastRunStatus = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    LastRunMessage = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    LastRead = table.Column<int>(type: "integer", nullable: false),
                    LastAdded = table.Column<int>(type: "integer", nullable: false),
                    LastSkipped = table.Column<int>(type: "integer", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_feeds", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_feeds_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_job_fetch_feeds_job_fetch_presets_PresetId",
                        column: x => x.PresetId,
                        principalTable: "job_fetch_presets",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "job_fetch_history",
                columns: table => new
                {
                    FeedId = table.Column<Guid>(type: "uuid", nullable: false),
                    Key = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    SeenAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_history", x => new { x.FeedId, x.Key });
                    table.ForeignKey(
                        name: "FK_job_fetch_history_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_job_fetch_history_job_fetch_feeds_FeedId",
                        column: x => x.FeedId,
                        principalTable: "job_fetch_feeds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "job_fetch_runs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    FeedId = table.Column<Guid>(type: "uuid", nullable: true),
                    FeedName = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false, defaultValue: ""),
                    StartedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    FinishedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Trigger = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Read = table.Column<int>(type: "integer", nullable: false),
                    Added = table.Column<int>(type: "integer", nullable: false),
                    AlreadyThere = table.Column<int>(type: "integer", nullable: false),
                    Filtered = table.Column<int>(type: "integer", nullable: false),
                    ReasonsJson = table.Column<string>(type: "text", nullable: false, defaultValue: "{}"),
                    EnginesJson = table.Column<string>(type: "text", nullable: false, defaultValue: "[]"),
                    SamplesJson = table.Column<string>(type: "text", nullable: false, defaultValue: "[]"),
                    Message = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_runs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_runs_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_job_fetch_runs_job_fetch_feeds_FeedId",
                        column: x => x.FeedId,
                        principalTable: "job_fetch_feeds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_boards_UserId_Provider_Token",
                table: "job_fetch_boards",
                columns: new[] { "UserId", "Provider", "Token" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_feeds_PresetId",
                table: "job_fetch_feeds",
                column: "PresetId");

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_feeds_UserId",
                table: "job_fetch_feeds",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_history_FeedId_SeenAt",
                table: "job_fetch_history",
                columns: new[] { "FeedId", "SeenAt" });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_history_UserId",
                table: "job_fetch_history",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_presets_UserId_Name",
                table: "job_fetch_presets",
                columns: new[] { "UserId", "Name" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_runs_FeedId_FinishedAt",
                table: "job_fetch_runs",
                columns: new[] { "FeedId", "FinishedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_runs_UserId_FinishedAt",
                table: "job_fetch_runs",
                columns: new[] { "UserId", "FinishedAt" });

            // ADR 064: move the jobright setup into a preset + feed, then history and runs, before the old tables go.
            migrationBuilder.Sql(@"
INSERT INTO job_fetch_presets (""Id"", ""UserId"", ""Name"", ""Description"", ""FiltersJson"", ""CreatedAt"", ""UpdatedAt"")
SELECT gen_random_uuid(), c.""UserId"", 'United States · Remote', 'Remote U.S. roles from the last 24 hours. Skips No-H1B, clearance, hybrid/on-site and non-U.S. regions. The settings jobright used before presets.',
       CASE WHEN c.""FiltersJson"" = '' THEN '{""sort"":""recent"",""remoteOnly"":true,""postedWithinHours"":24,""locations"":[""us""],""acceptWorldwide"":true,""acceptUnspecifiedLocation"":true,""englishOnly"":false,""roleKeywords"":[""Engineer"",""Engineering"",""Developer"",""Architect"",""Software"",""Programmer"",""Data"",""Analyst"",""Scientist"",""Machine Learning"",""ML"",""AI"",""DevOps"",""SRE"",""Site Reliability"",""Security"",""Platform"",""Cloud"",""Infrastructure"",""Full Stack"",""Full-Stack"",""Backend"",""Back-end"",""Frontend"",""Front-end"",""QA"",""Technical"",""Solutions""],""excludeTitleWords"":[""Intern"",""Internship"",""Volunteer"",""Unpaid"",""Hybrid"",""Onsite"",""On-site"",""Clearance"",""LATAM"",""EMEA"",""EU"",""Canada"",""India"",""Pakistan"",""Vietnam"",""Manager"",""Partner""],""skipNoH1b"":true,""skipCitizenOnly"":false,""skipClearanceRequired"":true,""skipWorkAuthRequired"":false,""skipTags"":[],""advancedEnabled"":true,""includeTitleWords"":[],""excludeJdWords"":[""clearance"",""security clearance"",""relocation"",""relocate"",""hybrid"",""federal"",""government""],""excludeCompanies"":[""CrowdStrike"",""Google""],""excludeLinkSites"":[""linkedin.com"",""indeed.com"",""jobright.ai""],""onePerCompany"":true,""onePerCompanyDays"":6,""rememberChecked"":true,""rememberDays"":3,""preferredTitles"":[]}'
            ELSE ((c.""FiltersJson""::jsonb - 'catchUpShortfall')
                  || '{""locations"":[""us""],""acceptWorldwide"":true,""acceptUnspecifiedLocation"":true,""englishOnly"":false,""roleKeywords"":[""Engineer"",""Engineering"",""Developer"",""Architect"",""Software"",""Programmer"",""Data"",""Analyst"",""Scientist"",""Machine Learning"",""ML"",""AI"",""DevOps"",""SRE"",""Site Reliability"",""Security"",""Platform"",""Cloud"",""Infrastructure"",""Full Stack"",""Full-Stack"",""Backend"",""Back-end"",""Frontend"",""Front-end"",""QA"",""Technical"",""Solutions""]}'::jsonb)::text
       END,
       now(), now()
FROM jobright_connections c;

INSERT INTO job_fetch_presets (""Id"", ""UserId"", ""Name"", ""Description"", ""FiltersJson"", ""CreatedAt"", ""UpdatedAt"")
SELECT gen_random_uuid(), c.""UserId"", 'Latin America · Remote (English)', 'Fully remote roles open to Latin America (or worldwide), posted in English, from the last 24 hours. Skips U.S.-only, citizen-only, clearance and Spanish/Portuguese-fluency roles.', '{""sort"":""recent"",""remoteOnly"":true,""postedWithinHours"":24,""locations"":[""latam""],""acceptWorldwide"":true,""acceptUnspecifiedLocation"":false,""englishOnly"":true,""roleKeywords"":[""Engineer"",""Engineering"",""Developer"",""Architect"",""Software"",""Programmer"",""Data"",""Analyst"",""Scientist"",""Machine Learning"",""ML"",""AI"",""DevOps"",""SRE"",""Site Reliability"",""Security"",""Platform"",""Cloud"",""Infrastructure"",""Full Stack"",""Full-Stack"",""Backend"",""Back-end"",""Frontend"",""Front-end"",""QA"",""Technical"",""Solutions""],""excludeTitleWords"":[""Intern"",""Internship"",""Volunteer"",""Unpaid"",""Hybrid"",""Onsite"",""On-site"",""In-office"",""Clearance"",""US Only"",""U.S. Only"",""USA Only"",""EMEA"",""EU"",""Europe"",""APAC"",""Canada"",""India"",""Pakistan"",""Vietnam"",""Philippines"",""Manager"",""Partner""],""skipNoH1b"":false,""skipCitizenOnly"":true,""skipClearanceRequired"":true,""skipWorkAuthRequired"":true,""skipTags"":[],""advancedEnabled"":true,""includeTitleWords"":[],""excludeJdWords"":[""clearance"",""security clearance"",""relocation"",""relocate"",""hybrid"",""on-site"",""in-office"",""federal"",""government"",""fluent in Spanish"",""fluency in Spanish"",""Spanish fluency"",""native Spanish"",""fluent in Portuguese"",""fluency in Portuguese"",""Portuguese fluency"",""native Portuguese"",""bilingual"",""US residents only"",""U.S. residents only"",""must reside in the US"",""must be located in the US"",""must be based in the US""],""excludeCompanies"":[""CrowdStrike"",""Google""],""excludeLinkSites"":[""linkedin.com"",""indeed.com"",""jobright.ai""],""onePerCompany"":true,""onePerCompanyDays"":6,""rememberChecked"":true,""rememberDays"":3,""preferredTitles"":[]}', now() + interval '1 second', now() + interval '1 second'
FROM jobright_connections c;

INSERT INTO job_fetch_feeds (""Id"", ""UserId"", ""Name"", ""Enabled"", ""SourceId"", ""LocationSheetId"", ""LocationName"", ""PresetId"",
    ""EnginesJson"", ""MaxNewJobs"", ""CatchUpShortfall"", ""CarryOverJobs"", ""IntervalHours"", ""LastRunAt"", ""LastRunStatus"",
    ""LastRunMessage"", ""LastRead"", ""LastAdded"", ""LastSkipped"", ""CreatedAt"", ""UpdatedAt"")
SELECT gen_random_uuid(), c.""UserId"", left(CASE WHEN c.""LocationName"" = '' THEN 'Main feed' ELSE c.""LocationName"" || ' feed' END, 100),
       true, c.""SourceId"", c.""LocationSheetId"", c.""LocationName"", p.""Id"",
       '[{""engine"":""jobright"",""enabled"":true,""maxNewJobs"":null,""keywords"":[]},{""engine"":""himalayas"",""enabled"":false,""maxNewJobs"":null,""keywords"":[]},{""engine"":""greenhouse"",""enabled"":false,""maxNewJobs"":null,""keywords"":[]},{""engine"":""lever"",""enabled"":false,""maxNewJobs"":null,""keywords"":[]},{""engine"":""ashby"",""enabled"":false,""maxNewJobs"":null,""keywords"":[]}]',
       c.""MaxNewJobs"",
       CASE WHEN c.""FiltersJson"" = '' THEN false ELSE coalesce((c.""FiltersJson""::jsonb ->> 'catchUpShortfall')::boolean, false) END,
       c.""CarryOverJobs"", c.""IntervalHours"", c.""LastRunAt"", c.""LastRunStatus"", c.""LastRunMessage"",
       c.""LastRead"", c.""LastAdded"", c.""LastSkipped"", now(), now()
FROM jobright_connections c
JOIN job_fetch_presets p ON p.""UserId"" = c.""UserId"" AND p.""Name"" = 'United States · Remote'
WHERE c.""SourceId"" IS NOT NULL AND c.""LocationSheetId"" IS NOT NULL;

INSERT INTO job_fetch_history (""FeedId"", ""Key"", ""UserId"", ""SeenAt"")
SELECT f.""Id"", 'jobright:' || s.""JobId"", s.""UserId"", s.""SeenAt""
FROM jobright_seen_jobs s
JOIN job_fetch_feeds f ON f.""UserId"" = s.""UserId""
ON CONFLICT DO NOTHING;

INSERT INTO job_fetch_runs (""Id"", ""UserId"", ""FeedId"", ""FeedName"", ""StartedAt"", ""FinishedAt"", ""Trigger"", ""Status"",
    ""Read"", ""Added"", ""AlreadyThere"", ""Filtered"", ""ReasonsJson"", ""EnginesJson"", ""SamplesJson"", ""Message"")
SELECT r.""Id"", r.""UserId"", f.""Id"", coalesce(f.""Name"", ''), r.""StartedAt"", r.""FinishedAt"", r.""Trigger"", r.""Status"",
       r.""Read"", r.""Added"", r.""AlreadyThere"", r.""Filtered"", r.""ReasonsJson"",
       json_build_array(json_build_object('engine', 'jobright', 'status', r.""Status"", 'note', '', 'read', r.""Read"",
           'added', r.""Added"", 'skipped', r.""AlreadyThere"", 'filtered', r.""Filtered"", 'checked', 0))::text,
       '[]', r.""Message""
FROM jobright_fetch_runs r
LEFT JOIN job_fetch_feeds f ON f.""UserId"" = r.""UserId"";
");

            migrationBuilder.DropTable(
                name: "jobright_fetch_runs");

            migrationBuilder.DropTable(
                name: "jobright_seen_jobs");

            migrationBuilder.DropColumn(
                name: "CarryOverJobs",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "FiltersJson",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "IntervalHours",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastAdded",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastRead",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastRunAt",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastRunMessage",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastRunStatus",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LastSkipped",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LocationName",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "LocationSheetId",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "MaxNewJobs",
                table: "jobright_connections");

            migrationBuilder.DropColumn(
                name: "SourceId",
                table: "jobright_connections");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "job_fetch_boards");

            migrationBuilder.DropTable(
                name: "job_fetch_history");

            migrationBuilder.DropTable(
                name: "job_fetch_runs");

            migrationBuilder.DropTable(
                name: "job_fetch_feeds");

            migrationBuilder.DropTable(
                name: "job_fetch_presets");

            migrationBuilder.AddColumn<int>(
                name: "CarryOverJobs",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "FiltersJson",
                table: "jobright_connections",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "IntervalHours",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "LastAdded",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<int>(
                name: "LastRead",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "LastRunAt",
                table: "jobright_connections",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "LastRunMessage",
                table: "jobright_connections",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "LastRunStatus",
                table: "jobright_connections",
                type: "character varying(40)",
                maxLength: 40,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "LastSkipped",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "LocationName",
                table: "jobright_connections",
                type: "character varying(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "LocationSheetId",
                table: "jobright_connections",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "MaxNewJobs",
                table: "jobright_connections",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<Guid>(
                name: "SourceId",
                table: "jobright_connections",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "jobright_fetch_runs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Added = table.Column<int>(type: "integer", nullable: false),
                    AlreadyThere = table.Column<int>(type: "integer", nullable: false),
                    Filtered = table.Column<int>(type: "integer", nullable: false),
                    FinishedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Message = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    Read = table.Column<int>(type: "integer", nullable: false),
                    ReasonsJson = table.Column<string>(type: "text", nullable: false, defaultValue: "{}"),
                    StartedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Trigger = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_jobright_fetch_runs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_jobright_fetch_runs_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "jobright_seen_jobs",
                columns: table => new
                {
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    JobId = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    SeenAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_jobright_seen_jobs", x => new { x.UserId, x.JobId });
                    table.ForeignKey(
                        name: "FK_jobright_seen_jobs_groups_UserId",
                        column: x => x.UserId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_jobright_fetch_runs_UserId_FinishedAt",
                table: "jobright_fetch_runs",
                columns: new[] { "UserId", "FinishedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_jobright_seen_jobs_UserId_SeenAt",
                table: "jobright_seen_jobs",
                columns: new[] { "UserId", "SeenAt" });
        }
    }
}
