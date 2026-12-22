using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class JobrightFetchRuns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "jobright_fetch_runs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    StartedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    FinishedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Trigger = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Read = table.Column<int>(type: "integer", nullable: false),
                    Added = table.Column<int>(type: "integer", nullable: false),
                    AlreadyThere = table.Column<int>(type: "integer", nullable: false),
                    Filtered = table.Column<int>(type: "integer", nullable: false),
                    ReasonsJson = table.Column<string>(type: "text", nullable: false, defaultValue: "{}"),
                    Message = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_jobright_fetch_runs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_jobright_fetch_runs_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_jobright_fetch_runs_UserId_FinishedAt",
                table: "jobright_fetch_runs",
                columns: new[] { "UserId", "FinishedAt" });

            // Backfill runs logged before this table existed (only the finish time is known for those).
            migrationBuilder.Sql(@"insert into jobright_fetch_runs (""Id"", ""UserId"", ""StartedAt"", ""FinishedAt"", ""Trigger"", ""Status"", ""Read"", ""Added"", ""AlreadyThere"", ""Filtered"", ""ReasonsJson"", ""Message"")
select gen_random_uuid(), l.""UserId"", l.""OccurredAt"", l.""OccurredAt"",
  case when l.""Summary"" like '%(scheduled)%' then 'schedule' else 'manual' end,
  case when l.""Action"" = 'jobright-fetch' then 'ok' else left(substring(l.""Action"" from 'jobright-fetch-(.*)$'), 20) end,
  coalesce(substring(l.""Detail"" from 'Read (\d+)')::int, 0),
  coalesce(substring(l.""Summary"" from 'added (\d+)')::int, 0),
  coalesce(substring(l.""Detail"" from '(\d+) already')::int, 0),
  coalesce(substring(l.""Detail"" from '(\d+) filtered out')::int, 0),
  coalesce((select jsonb_object_agg(trim(m[1]), m[2]::int)
            from regexp_matches(coalesce(substring(l.""Detail"" from 'filtered out \(([^)]*)\)'), ''), '\s*([^,]+?) (\d+)(?:,|$)', 'g') as m), '{}'::jsonb)::text,
  left(coalesce(l.""Detail"", ''), 4000)
from job_application_logs l
where l.""Category"" = 'sources' and l.""Action"" like 'jobright-fetch%';");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "jobright_fetch_runs");
        }
    }
}
