using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddAiUsageEvents : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ai_usage_events",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    OccurredAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ApiKeyId = table.Column<Guid>(type: "uuid", nullable: true),
                    ApiKeyName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Provider = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Model = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    Feature = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Purpose = table.Column<string>(type: "character varying(120)", maxLength: 120, nullable: false),
                    ProfileId = table.Column<Guid>(type: "uuid", nullable: true),
                    ProfileName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Subject = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Calls = table.Column<int>(type: "integer", nullable: false),
                    InputTokens = table.Column<int>(type: "integer", nullable: false),
                    OutputTokens = table.Column<int>(type: "integer", nullable: false),
                    CostUsd = table.Column<decimal>(type: "numeric(18,8)", precision: 18, scale: 8, nullable: false),
                    Imported = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ai_usage_events", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ai_usage_events_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ai_usage_events_UserId_OccurredAt",
                table: "ai_usage_events",
                columns: new[] { "UserId", "OccurredAt" });

            // Import history from before per-request tracking: one row per resume generation (both steps of a
            // two-step generation together) and one row per Mail Check hour. The key used was not recorded then.
            migrationBuilder.Sql("""
                INSERT INTO ai_usage_events ("Id", "UserId", "OccurredAt", "ApiKeyId", "ApiKeyName", "Provider", "Model",
                    "Feature", "Purpose", "ProfileId", "ProfileName", "Subject", "Calls", "InputTokens", "OutputTokens",
                    "CostUsd", "Imported")
                SELECT g."Id", g."UserId", g."CreatedAt", NULL, '',
                    CASE g."Provider" WHEN 1 THEN 'anthropic' ELSE 'openai' END,
                    g."Model", 'resume',
                    CASE g."Method" WHEN 1 THEN 'Resume (two step, both steps)' ELSE 'Resume (one step)' END,
                    g."ProfileId", COALESCE(p."Title", ''),
                    LEFT(g."CompanyName" || ' · ' || g."Position", 300),
                    CASE g."Method" WHEN 1 THEN 2 ELSE 1 END,
                    g."PromptTokens", g."CompletionTokens", g."EstimatedCostUsd", TRUE
                FROM job_resume_generations g
                LEFT JOIN job_catalog_items p ON p."Id" = g."ProfileId"
                WHERE g."PromptTokens" > 0 OR g."CompletionTokens" > 0;

                INSERT INTO ai_usage_events ("Id", "UserId", "OccurredAt", "ApiKeyId", "ApiKeyName", "Provider", "Model",
                    "Feature", "Purpose", "ProfileId", "ProfileName", "Subject", "Calls", "InputTokens", "OutputTokens",
                    "CostUsd", "Imported")
                SELECT h."Id", h."UserId", h."CapturedHour", NULL, '',
                    CASE WHEN h."LastModel" LIKE 'claude-%' THEN 'anthropic' ELSE 'openai' END,
                    h."LastModel", 'mail-check', 'Classify mail', NULL, '', 'Hourly total from before per-request tracking',
                    h."CallCount", h."PromptTokens", h."CompletionTokens", h."EstimatedCostUsd", TRUE
                FROM mail_check_usage_hours h
                WHERE h."CallCount" > 0;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ai_usage_events");
        }
    }
}
