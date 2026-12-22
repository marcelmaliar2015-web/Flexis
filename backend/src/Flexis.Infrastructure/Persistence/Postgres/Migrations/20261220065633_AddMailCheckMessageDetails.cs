using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddMailCheckMessageDetails : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_mail_check_processed_messages_UserId",
                table: "mail_check_processed_messages");

            migrationBuilder.AddColumn<string>(
                name: "FromAddress",
                table: "mail_check_processed_messages",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "ReceivedAt",
                table: "mail_check_processed_messages",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "Snippet",
                table: "mail_check_processed_messages",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Subject",
                table: "mail_check_processed_messages",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "ThreadId",
                table: "mail_check_processed_messages",
                type: "character varying(256)",
                maxLength: 256,
                nullable: false,
                defaultValue: "");

            migrationBuilder.CreateIndex(
                name: "IX_mail_check_processed_messages_UserId_ReceivedAt",
                table: "mail_check_processed_messages",
                columns: new[] { "UserId", "ReceivedAt" });

            // Mail labeled before this change: take subject and sender from the latest Mail Check log line.
            migrationBuilder.Sql("""
                UPDATE mail_check_processed_messages AS p
                SET "Subject" = LEFT(l."Subject", 500), "FromAddress" = LEFT(l."FromAddress", 500)
                FROM (
                    SELECT DISTINCT ON ("MailConnectionId", "MessageId") "MailConnectionId", "MessageId", "Subject", "FromAddress"
                    FROM mail_check_action_logs
                    WHERE "MessageId" <> '' AND "MailConnectionId" IS NOT NULL
                    ORDER BY "MailConnectionId", "MessageId", "OccurredAt" DESC
                ) AS l
                WHERE p."MailConnectionId" = l."MailConnectionId" AND p."MessageId" = l."MessageId" AND p."Subject" = '';
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_mail_check_processed_messages_UserId_ReceivedAt",
                table: "mail_check_processed_messages");

            migrationBuilder.DropColumn(
                name: "FromAddress",
                table: "mail_check_processed_messages");

            migrationBuilder.DropColumn(
                name: "ReceivedAt",
                table: "mail_check_processed_messages");

            migrationBuilder.DropColumn(
                name: "Snippet",
                table: "mail_check_processed_messages");

            migrationBuilder.DropColumn(
                name: "Subject",
                table: "mail_check_processed_messages");

            migrationBuilder.DropColumn(
                name: "ThreadId",
                table: "mail_check_processed_messages");

            migrationBuilder.CreateIndex(
                name: "IX_mail_check_processed_messages_UserId",
                table: "mail_check_processed_messages",
                column: "UserId");
        }
    }
}
