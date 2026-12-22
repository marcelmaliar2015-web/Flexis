using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddResumeGenerationPrompts : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "HasPrompt",
                table: "job_resume_generations",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateTable(
                name: "job_resume_generation_prompts",
                columns: table => new
                {
                    GenerationId = table.Column<Guid>(type: "uuid", nullable: false),
                    SystemPrompt = table.Column<string>(type: "text", nullable: false),
                    UserPrompt = table.Column<string>(type: "text", nullable: false),
                    Response = table.Column<string>(type: "text", nullable: false),
                    DriveFileId = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    DriveUrl = table.Column<string>(type: "character varying(2048)", maxLength: 2048, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_job_resume_generation_prompts", x => x.GenerationId);
                    table.ForeignKey(
                        name: "FK_job_resume_generation_prompts_job_resume_generations_Genera~",
                        column: x => x.GenerationId,
                        principalTable: "job_resume_generations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "job_resume_generation_prompts");

            migrationBuilder.DropColumn(
                name: "HasPrompt",
                table: "job_resume_generations");
        }
    }
}
