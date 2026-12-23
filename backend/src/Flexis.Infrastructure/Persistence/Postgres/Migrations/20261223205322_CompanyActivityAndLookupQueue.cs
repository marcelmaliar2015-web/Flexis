using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class CompanyActivityAndLookupQueue : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<DateTimeOffset>(
                name: "CheckedAt",
                table: "job_fetch_board_probes",
                type: "timestamp with time zone",
                nullable: true,
                oldClrType: typeof(DateTimeOffset),
                oldType: "timestamp with time zone");

            migrationBuilder.AddColumn<string>(
                name: "BoardProvider",
                table: "job_fetch_board_probes",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "BoardToken",
                table: "job_fetch_board_probes",
                type: "character varying(200)",
                maxLength: 200,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Candidates",
                table: "job_fetch_board_probes",
                type: "character varying(600)",
                maxLength: 600,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Company",
                table: "job_fetch_board_probes",
                type: "character varying(300)",
                maxLength: 300,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "QueuedAt",
                table: "job_fetch_board_probes",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTimeOffset(new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)));

            migrationBuilder.AddColumn<string>(
                name: "Source",
                table: "job_fetch_board_probes",
                type: "character varying(20)",
                maxLength: 20,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Titles",
                table: "job_fetch_board_probes",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateTable(
                name: "job_fetch_added_jobs",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    FeedId = table.Column<Guid>(type: "uuid", nullable: false),
                    Engine = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    Company = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    CompanyKey = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    BoardProvider = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    BoardToken = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    AddedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_added_jobs", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_added_jobs_job_fetch_feeds_FeedId",
                        column: x => x.FeedId,
                        principalTable: "job_fetch_feeds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "job_fetch_board_feed_stats",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    FeedId = table.Column<Guid>(type: "uuid", nullable: false),
                    BoardId = table.Column<Guid>(type: "uuid", nullable: false),
                    FirstReadAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LastReadAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    Reads = table.Column<int>(type: "integer", nullable: false),
                    LastOpen = table.Column<int>(type: "integer", nullable: false),
                    LastMatching = table.Column<int>(type: "integer", nullable: false),
                    LastFresh = table.Column<int>(type: "integer", nullable: false),
                    LastMatchedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    LastFreshAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_fetch_board_feed_stats", x => x.Id);
                    table.ForeignKey(
                        name: "FK_job_fetch_board_feed_stats_job_fetch_boards_BoardId",
                        column: x => x.BoardId,
                        principalTable: "job_fetch_boards",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_job_fetch_board_feed_stats_job_fetch_feeds_FeedId",
                        column: x => x.FeedId,
                        principalTable: "job_fetch_feeds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_board_probes_CheckedAt_QueuedAt",
                table: "job_fetch_board_probes",
                columns: new[] { "CheckedAt", "QueuedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_added_jobs_FeedId",
                table: "job_fetch_added_jobs",
                column: "FeedId");

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_added_jobs_UserId_AddedAt",
                table: "job_fetch_added_jobs",
                columns: new[] { "UserId", "AddedAt" });

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_board_feed_stats_BoardId",
                table: "job_fetch_board_feed_stats",
                column: "BoardId");

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_board_feed_stats_FeedId_BoardId",
                table: "job_fetch_board_feed_stats",
                columns: new[] { "FeedId", "BoardId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_job_fetch_board_feed_stats_UserId",
                table: "job_fetch_board_feed_stats",
                column: "UserId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "job_fetch_added_jobs");

            migrationBuilder.DropTable(
                name: "job_fetch_board_feed_stats");

            migrationBuilder.DropIndex(
                name: "IX_job_fetch_board_probes_CheckedAt_QueuedAt",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "BoardProvider",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "BoardToken",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "Candidates",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "Company",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "QueuedAt",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "Source",
                table: "job_fetch_board_probes");

            migrationBuilder.DropColumn(
                name: "Titles",
                table: "job_fetch_board_probes");

            migrationBuilder.AlterColumn<DateTimeOffset>(
                name: "CheckedAt",
                table: "job_fetch_board_probes",
                type: "timestamp with time zone",
                nullable: false,
                defaultValue: new DateTimeOffset(new DateTime(1, 1, 1, 0, 0, 0, 0, DateTimeKind.Unspecified), new TimeSpan(0, 0, 0, 0, 0)),
                oldClrType: typeof(DateTimeOffset),
                oldType: "timestamp with time zone",
                oldNullable: true);
        }
    }
}
