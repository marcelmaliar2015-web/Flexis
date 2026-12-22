using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddAiApiKeys : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "ApiKeyId",
                table: "mail_check_settings",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "ApiKeyId",
                table: "job_profile_resume_settings",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "ai_api_keys",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(80)", maxLength: 80, nullable: false),
                    Provider = table.Column<int>(type: "integer", nullable: false),
                    KeyProtected = table.Column<string>(type: "text", nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ai_api_keys", x => x.Id);
                    table.ForeignKey(
                        name: "FK_ai_api_keys_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            // Move the keys saved on Mail Check into named keys, keep Mail Check on the key of its active
            // provider, and assign each resume profile the key of the provider it had chosen. The encrypted
            // values are copied as-is (same protector).
            migrationBuilder.Sql("""
                INSERT INTO ai_api_keys ("Id", "UserId", "Name", "Provider", "KeyProtected", "CreatedAt", "UpdatedAt")
                SELECT gen_random_uuid(), "UserId", 'OpenAI key', 0, "ApiKeyProtected", now(), now()
                FROM mail_check_settings
                WHERE coalesce("ApiKeyProtected", '') <> '';

                INSERT INTO ai_api_keys ("Id", "UserId", "Name", "Provider", "KeyProtected", "CreatedAt", "UpdatedAt")
                SELECT gen_random_uuid(), "UserId", 'Claude key', 1, "AnthropicApiKeyProtected", now(), now()
                FROM mail_check_settings
                WHERE coalesce("AnthropicApiKeyProtected", '') <> '';

                UPDATE mail_check_settings AS m
                SET "ApiKeyId" = k."Id"
                FROM ai_api_keys AS k
                WHERE k."UserId" = m."UserId" AND k."Provider" = m."Provider";

                UPDATE job_profile_resume_settings AS s
                SET "ApiKeyId" = k."Id"
                FROM job_catalog_items AS p
                JOIN ai_api_keys AS k ON k."UserId" = p."UserId"
                WHERE p."Id" = s."ProfileId" AND s."Provider" IS NOT NULL AND k."Provider" = s."Provider";
                """);

            migrationBuilder.DropColumn(
                name: "AnthropicApiKeyProtected",
                table: "mail_check_settings");

            migrationBuilder.DropColumn(
                name: "ApiKeyProtected",
                table: "mail_check_settings");

            migrationBuilder.DropColumn(
                name: "Provider",
                table: "job_profile_resume_settings");

            migrationBuilder.CreateIndex(
                name: "IX_mail_check_settings_ApiKeyId",
                table: "mail_check_settings",
                column: "ApiKeyId");

            migrationBuilder.CreateIndex(
                name: "IX_job_profile_resume_settings_ApiKeyId",
                table: "job_profile_resume_settings",
                column: "ApiKeyId");

            migrationBuilder.CreateIndex(
                name: "IX_ai_api_keys_UserId_Name",
                table: "ai_api_keys",
                columns: new[] { "UserId", "Name" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_job_profile_resume_settings_ai_api_keys_ApiKeyId",
                table: "job_profile_resume_settings",
                column: "ApiKeyId",
                principalTable: "ai_api_keys",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_settings_ai_api_keys_ApiKeyId",
                table: "mail_check_settings",
                column: "ApiKeyId",
                principalTable: "ai_api_keys",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_job_profile_resume_settings_ai_api_keys_ApiKeyId",
                table: "job_profile_resume_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_settings_ai_api_keys_ApiKeyId",
                table: "mail_check_settings");

            migrationBuilder.DropTable(
                name: "ai_api_keys");

            migrationBuilder.DropIndex(
                name: "IX_mail_check_settings_ApiKeyId",
                table: "mail_check_settings");

            migrationBuilder.DropIndex(
                name: "IX_job_profile_resume_settings_ApiKeyId",
                table: "job_profile_resume_settings");

            migrationBuilder.DropColumn(
                name: "ApiKeyId",
                table: "mail_check_settings");

            migrationBuilder.DropColumn(
                name: "ApiKeyId",
                table: "job_profile_resume_settings");

            migrationBuilder.AddColumn<string>(
                name: "AnthropicApiKeyProtected",
                table: "mail_check_settings",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "ApiKeyProtected",
                table: "mail_check_settings",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<int>(
                name: "Provider",
                table: "job_profile_resume_settings",
                type: "integer",
                nullable: true);
        }
    }
}
