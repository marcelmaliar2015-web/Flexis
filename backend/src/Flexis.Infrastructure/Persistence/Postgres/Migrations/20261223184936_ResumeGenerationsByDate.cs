using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class ResumeGenerationsByDate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_job_resume_generations_UserId",
                table: "job_resume_generations");

            migrationBuilder.CreateIndex(
                name: "IX_job_resume_generations_UserId_CreatedAt",
                table: "job_resume_generations",
                columns: new[] { "UserId", "CreatedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_job_resume_generations_UserId_CreatedAt",
                table: "job_resume_generations");

            migrationBuilder.CreateIndex(
                name: "IX_job_resume_generations_UserId",
                table: "job_resume_generations",
                column: "UserId");
        }
    }
}
