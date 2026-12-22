using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddTwoStepResumeGeneration : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "CareerPrompt",
                table: "job_resume_generation_prompts",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CareerResponse",
                table: "job_resume_generation_prompts",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CareerText",
                table: "job_resume_generation_prompts",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "CareerPrompt",
                table: "job_profile_resume_settings",
                type: "text",
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "TwoStepResumePrompt",
                table: "job_profile_resume_settings",
                type: "text",
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "CareerPrompt",
                table: "job_resume_generation_prompts");

            migrationBuilder.DropColumn(
                name: "CareerResponse",
                table: "job_resume_generation_prompts");

            migrationBuilder.DropColumn(
                name: "CareerText",
                table: "job_resume_generation_prompts");

            migrationBuilder.DropColumn(
                name: "CareerPrompt",
                table: "job_profile_resume_settings");

            migrationBuilder.DropColumn(
                name: "TwoStepResumePrompt",
                table: "job_profile_resume_settings");
        }
    }
}
