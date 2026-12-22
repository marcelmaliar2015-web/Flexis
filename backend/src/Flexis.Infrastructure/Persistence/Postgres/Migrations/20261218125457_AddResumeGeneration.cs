using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddResumeGeneration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Method",
                table: "job_profile_resume_settings",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "Model",
                table: "job_profile_resume_settings",
                type: "character varying(128)",
                maxLength: 128,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Provider",
                table: "job_profile_resume_settings",
                type: "integer",
                nullable: true);

            // The style catalog now has 12 styles (it used to accept up to 14); fall back to the default for the rest.
            migrationBuilder.Sql(
                "UPDATE job_profile_resume_settings SET \"ResumeStyle\" = NULL WHERE \"ResumeStyle\" > 12 OR \"ResumeStyle\" < 1;");

            migrationBuilder.CreateTable(
                name: "job_resume_generations",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    ProfileId = table.Column<Guid>(type: "uuid", nullable: false),
                    RunId = table.Column<Guid>(type: "uuid", nullable: false),
                    ListingKey = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: false),
                    CompanyName = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Position = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    Link = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: false),
                    Method = table.Column<int>(type: "integer", nullable: false),
                    Provider = table.Column<int>(type: "integer", nullable: false),
                    Model = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    StyleId = table.Column<int>(type: "integer", nullable: false),
                    Succeeded = table.Column<bool>(type: "boolean", nullable: false),
                    DriveFileId = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    Url = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: false),
                    Error = table.Column<string>(type: "character varying(1000)", maxLength: 1000, nullable: false),
                    PromptTokens = table.Column<int>(type: "integer", nullable: false),
                    CompletionTokens = table.Column<int>(type: "integer", nullable: false),
                    EstimatedCostUsd = table.Column<decimal>(type: "numeric(18,8)", precision: 18, scale: 8, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_resume_generations", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_resume_generations_job_catalog_items_ProfileId",
                        column: x => x.ProfileId,
                        principalTable: "job_catalog_items",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_job_resume_generations_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_job_resume_generations_ProfileId_CreatedAt",
                table: "job_resume_generations",
                columns: new[] { "ProfileId", "CreatedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_job_resume_generations_RunId",
                table: "job_resume_generations",
                column: "RunId");

            migrationBuilder.CreateIndex(
                name: "IX_job_resume_generations_UserId",
                table: "job_resume_generations",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "job_resume_generations");

            migrationBuilder.DropColumn(
                name: "Method",
                table: "job_profile_resume_settings");

            migrationBuilder.DropColumn(
                name: "Model",
                table: "job_profile_resume_settings");

            migrationBuilder.DropColumn(
                name: "Provider",
                table: "job_profile_resume_settings");
        }
    }
}
