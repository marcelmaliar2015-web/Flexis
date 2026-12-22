using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddGoogleClientFallbacks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<Guid>(
                name: "GoogleClientCredentialId",
                table: "mail_connections",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "GoogleClientCredentialId",
                table: "google_connections",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Label",
                table: "google_client_credentials",
                type: "character varying(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "Priority",
                table: "google_client_credentials",
                type: "integer",
                nullable: false,
                defaultValue: 0);

            // Existing connections were issued by the single saved client (first by Id); record it so
            // adding or reordering clients later keeps their refresh tokens working.
            migrationBuilder.Sql("""
                UPDATE google_client_credentials SET "Label" = 'Main' WHERE "Label" = '';
                UPDATE google_connections
                SET "GoogleClientCredentialId" = (SELECT "Id" FROM google_client_credentials ORDER BY "Id" LIMIT 1)
                WHERE "GoogleClientCredentialId" IS NULL;
                UPDATE mail_connections
                SET "GoogleClientCredentialId" = (SELECT "Id" FROM google_client_credentials ORDER BY "Id" LIMIT 1)
                WHERE "GoogleClientCredentialId" IS NULL AND "Provider" = 'Gmail';
                """);

            migrationBuilder.CreateTable(
                name: "google_fallback_grants",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GoogleConnectionId = table.Column<Guid>(type: "uuid", nullable: false),
                    GoogleClientCredentialId = table.Column<Guid>(type: "uuid", nullable: false),
                    RefreshTokenProtected = table.Column<string>(type: "text", nullable: false),
                    AccessTokenProtected = table.Column<string>(type: "text", nullable: false),
                    AccessTokenExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    LinkedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_google_fallback_grants", x => x.Id);
                    table.ForeignKey(
                        name: "FK_google_fallback_grants_google_client_credentials_GoogleClie~",
                        column: x => x.GoogleClientCredentialId,
                        principalTable: "google_client_credentials",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_google_fallback_grants_google_connections_GoogleConnectionId",
                        column: x => x.GoogleConnectionId,
                        principalTable: "google_connections",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_mail_connections_GoogleClientCredentialId",
                table: "mail_connections",
                column: "GoogleClientCredentialId");

            migrationBuilder.CreateIndex(
                name: "IX_google_connections_GoogleClientCredentialId",
                table: "google_connections",
                column: "GoogleClientCredentialId");

            migrationBuilder.CreateIndex(
                name: "IX_google_client_credentials_Priority",
                table: "google_client_credentials",
                column: "Priority");

            migrationBuilder.CreateIndex(
                name: "IX_google_fallback_grants_GoogleClientCredentialId",
                table: "google_fallback_grants",
                column: "GoogleClientCredentialId");

            migrationBuilder.CreateIndex(
                name: "IX_google_fallback_grants_GoogleConnectionId_GoogleClientCrede~",
                table: "google_fallback_grants",
                columns: new[] { "GoogleConnectionId", "GoogleClientCredentialId" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_google_connections_google_client_credentials_GoogleClientCr~",
                table: "google_connections",
                column: "GoogleClientCredentialId",
                principalTable: "google_client_credentials",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_connections_google_client_credentials_GoogleClientCred~",
                table: "mail_connections",
                column: "GoogleClientCredentialId",
                principalTable: "google_client_credentials",
                principalColumn: "Id",
                onDelete: ReferentialAction.Restrict);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_google_connections_google_client_credentials_GoogleClientCr~",
                table: "google_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_connections_google_client_credentials_GoogleClientCred~",
                table: "mail_connections");

            migrationBuilder.DropTable(
                name: "google_fallback_grants");

            migrationBuilder.DropIndex(
                name: "IX_mail_connections_GoogleClientCredentialId",
                table: "mail_connections");

            migrationBuilder.DropIndex(
                name: "IX_google_connections_GoogleClientCredentialId",
                table: "google_connections");

            migrationBuilder.DropIndex(
                name: "IX_google_client_credentials_Priority",
                table: "google_client_credentials");

            migrationBuilder.DropColumn(
                name: "GoogleClientCredentialId",
                table: "mail_connections");

            migrationBuilder.DropColumn(
                name: "GoogleClientCredentialId",
                table: "google_connections");

            migrationBuilder.DropColumn(
                name: "Label",
                table: "google_client_credentials");

            migrationBuilder.DropColumn(
                name: "Priority",
                table: "google_client_credentials");
        }
    }
}
