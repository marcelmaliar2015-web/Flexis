using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddJobrightFilterFingerprint : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "FilterFingerprint",
                table: "jobright_connections",
                type: "character varying(64)",
                maxLength: 64,
                nullable: false,
                defaultValue: "");

            // The user widened their jobright filter before fingerprints existed: drop the old feed bookmark once so
            // the next run reads the new list from the top (fetch history still skips jobs already checked).
            migrationBuilder.Sql("""
                UPDATE jobright_connections SET "ScanAnchorJobId" = '', "ScanAnchorDepth" = 0, "ScanComplete" = FALSE;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FilterFingerprint",
                table: "jobright_connections");
        }
    }
}
