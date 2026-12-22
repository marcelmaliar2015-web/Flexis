using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddJobrightConnections : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "jobright_connections",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    SessionProtected = table.Column<string>(type: "text", nullable: false),
                    SessionState = table.Column<int>(type: "integer", nullable: false),
                    SessionCheckedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    FilterName = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    SourceId = table.Column<Guid>(type: "uuid", nullable: true),
                    LocationSheetId = table.Column<int>(type: "integer", nullable: true),
                    LocationName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    MaxNewJobs = table.Column<int>(type: "integer", nullable: false),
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
                    table.PrimaryKey("PK_jobright_connections", x => x.Id);
                    table.ForeignKey(
                        name: "FK_jobright_connections_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_jobright_connections_UserId",
                table: "jobright_connections",
                column: "UserId",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "jobright_connections");
        }
    }
}
