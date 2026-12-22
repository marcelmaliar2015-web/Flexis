using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class JobrightHistoryAddedOnly : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            // Fetch history now holds only jobs a fetch added. The old rows mix in rejected jobs, which would keep
            // hiding them, and can't be told apart, so start over. Jobs still in the sheet are skipped by the sheet check.
            migrationBuilder.Sql("DELETE FROM jobright_seen_jobs;");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {

        }
    }
}
