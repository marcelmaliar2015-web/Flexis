using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class TabPermissionsCustomRoles : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "PermissionOverrides",
                table: "group_memberships",
                type: "character varying(2000)",
                maxLength: 2000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(500)",
                oldMaxLength: 500);

            migrationBuilder.AddColumn<Guid>(
                name: "CustomRoleId",
                table: "group_memberships",
                type: "uuid",
                nullable: true);

            migrationBuilder.CreateTable(
                name: "group_roles",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    NameKey = table.Column<string>(type: "character varying(40)", maxLength: 40, nullable: false),
                    Description = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    Permissions = table.Column<string>(type: "character varying(2000)", maxLength: 2000, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_group_roles", x => x.Id);
                    table.ForeignKey(
                        name: "FK_group_roles_groups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_group_memberships_CustomRoleId",
                table: "group_memberships",
                column: "CustomRoleId");

            migrationBuilder.CreateIndex(
                name: "IX_group_roles_GroupId_NameKey",
                table: "group_roles",
                columns: new[] { "GroupId", "NameKey" },
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_group_memberships_group_roles_CustomRoleId",
                table: "group_memberships",
                column: "CustomRoleId",
                principalTable: "group_roles",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Before ADR 066 there were no custom roles or tab entries: members of a custom role become Viewers (the
            // safe choice) and tab entries are removed from the overrides.
            migrationBuilder.Sql("""
                UPDATE group_memberships SET "Role" = 'Viewer' WHERE "Role" = 'Custom';
                UPDATE group_memberships
                SET "PermissionOverrides" = COALESCE((
                    SELECT string_agg(part, ';')
                    FROM unnest(string_to_array("PermissionOverrides", ';')) AS part
                    WHERE position('.' in part) = 0), '');
                """);

            migrationBuilder.DropForeignKey(
                name: "FK_group_memberships_group_roles_CustomRoleId",
                table: "group_memberships");

            migrationBuilder.DropTable(
                name: "group_roles");

            migrationBuilder.DropIndex(
                name: "IX_group_memberships_CustomRoleId",
                table: "group_memberships");

            migrationBuilder.DropColumn(
                name: "CustomRoleId",
                table: "group_memberships");

            migrationBuilder.AlterColumn<string>(
                name: "PermissionOverrides",
                table: "group_memberships",
                type: "character varying(500)",
                maxLength: 500,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "character varying(2000)",
                oldMaxLength: 2000);
        }
    }
}
