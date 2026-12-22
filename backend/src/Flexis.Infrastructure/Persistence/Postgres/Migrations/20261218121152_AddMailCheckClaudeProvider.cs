using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddMailCheckClaudeProvider : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "AnthropicApiKeyProtected",
                table: "mail_check_settings",
                type: "text",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "AnthropicModel",
                table: "mail_check_settings",
                type: "character varying(128)",
                maxLength: 128,
                nullable: false,
                defaultValue: "claude-opus-5-5");

            migrationBuilder.AddColumn<int>(
                name: "Provider",
                table: "mail_check_settings",
                type: "integer",
                nullable: false,
                defaultValue: 0);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "AnthropicApiKeyProtected",
                table: "mail_check_settings");

            migrationBuilder.DropColumn(
                name: "AnthropicModel",
                table: "mail_check_settings");

            migrationBuilder.DropColumn(
                name: "Provider",
                table: "mail_check_settings");
        }
    }
}
