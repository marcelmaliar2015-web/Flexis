using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Flexis.Infrastructure.Persistence.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class AddGroups : Migration
    {
        /// <summary>
        /// The owner is the single Admin; with several Admins, the one owning the most rows (then the oldest account);
        /// with no Admin, the user owning the most rows. The owner becomes Super Admin and Admin of Flexis (id = owner
        /// id); every user joins Flexis with their old role. Any other user that owns rows (not expected) gets a group
        /// of their own with id = their user id, so no row has to move. Saved OAuth clients go to Flexis.
        /// </summary>
        private const string MoveDataToGroupsSql = """
            DO $migration$
            DECLARE
                -- Tables whose rows belong to the data owner, now a group (GroupOwnedTables in code).
                owned_tables text[] := ARRAY[
                    'ai_api_keys', 'ai_usage_events', 'desktop_mail_events', 'google_connections', 'job_application_logs',
                    'job_catalog_items', 'job_financial_invoices', 'job_financial_settings', 'job_financial_snapshots',
                    'job_interview_suggestions', 'job_interviews', 'job_listing_copy_batches', 'job_listing_identities',
                    'job_listing_projections', 'job_listing_status_events', 'job_listing_status_states',
                    'job_pipeline_entries', 'job_profile_statistics_snapshots', 'job_resume_generations',
                    'job_resume_settings', 'job_sheet_sync_states', 'jobright_connections', 'jobright_fetch_runs',
                    'jobright_seen_jobs', 'mail_check_action_logs', 'mail_check_processed_messages',
                    'mail_check_scan_states', 'mail_check_settings', 'mail_check_usage_hours', 'mail_connections',
                    'pipeline_automations', 'profile_status_unlocks'];
                owner_id uuid;
                flexis_id uuid;
                tbl text;
                extra uuid;
            BEGIN
                CREATE TEMP TABLE adr061_row_counts (user_id uuid PRIMARY KEY, row_count bigint NOT NULL) ON COMMIT DROP;
                INSERT INTO adr061_row_counts SELECT "Id", 0 FROM users;
                FOREACH tbl IN ARRAY owned_tables LOOP
                    EXECUTE format(
                        'UPDATE adr061_row_counts c SET row_count = c.row_count + x.n
                         FROM (SELECT "UserId" AS id, count(*) AS n FROM %I GROUP BY "UserId") x WHERE x.id = c.user_id',
                        tbl);
                END LOOP;

                SELECT u."Id" INTO owner_id
                FROM users u JOIN adr061_row_counts c ON c.user_id = u."Id"
                ORDER BY (u."Role" = 'Admin') DESC, c.row_count DESC, u."CreatedAt", u."Id"
                LIMIT 1;

                IF owner_id IS NOT NULL THEN
                    flexis_id := owner_id;
                    INSERT INTO groups ("Id", "Name", "Slug", "TimeZoneId", "CreatedAt")
                    SELECT owner_id, 'Flexis', 'flexis', u."TimeZoneId", now() FROM users u WHERE u."Id" = owner_id;

                    UPDATE users SET "IsSuperAdmin" = true WHERE "Id" = owner_id;

                    INSERT INTO group_memberships ("Id", "GroupId", "UserId", "Role", "PermissionOverrides", "CreatedAt")
                    SELECT gen_random_uuid(), owner_id, u."Id",
                           CASE WHEN u."Id" = owner_id THEN 'Admin'
                                WHEN u."Role" IN ('Admin', 'User', 'Viewer') THEN u."Role"
                                ELSE 'Viewer' END,
                           '', u."CreatedAt"
                    FROM users u;

                    UPDATE users SET "LastGroupId" = owner_id;

                    FOR extra IN
                        SELECT c.user_id FROM adr061_row_counts c WHERE c.row_count > 0 AND c.user_id <> owner_id
                    LOOP
                        INSERT INTO groups ("Id", "Name", "Slug", "TimeZoneId", "CreatedAt")
                        SELECT u."Id", left(u."DisplayName", 88) || ' (personal)', 'personal-' || left(u."Id"::text, 8),
                               u."TimeZoneId", now()
                        FROM users u WHERE u."Id" = extra;
                        INSERT INTO group_memberships ("Id", "GroupId", "UserId", "Role", "PermissionOverrides", "CreatedAt")
                        VALUES (gen_random_uuid(), extra, extra, 'Admin', '', now());
                    END LOOP;
                ELSIF EXISTS (SELECT 1 FROM google_client_credentials) OR EXISTS (SELECT 1 FROM microsoft_client_credentials) THEN
                    flexis_id := gen_random_uuid();
                    INSERT INTO groups ("Id", "Name", "Slug", "TimeZoneId", "CreatedAt")
                    VALUES (flexis_id, 'Flexis', 'flexis', '', now());
                END IF;

                IF flexis_id IS NOT NULL THEN
                    UPDATE google_client_credentials SET "GroupId" = flexis_id;
                    UPDATE microsoft_client_credentials SET "GroupId" = flexis_id;
                END IF;
            END
            $migration$;
            """;

        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ai_api_keys_users_UserId",
                table: "ai_api_keys");

            migrationBuilder.DropForeignKey(
                name: "FK_ai_usage_events_users_UserId",
                table: "ai_usage_events");

            migrationBuilder.DropForeignKey(
                name: "FK_desktop_mail_events_users_UserId",
                table: "desktop_mail_events");

            migrationBuilder.DropForeignKey(
                name: "FK_google_connections_users_UserId",
                table: "google_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_job_application_logs_users_UserId",
                table: "job_application_logs");

            migrationBuilder.DropForeignKey(
                name: "FK_job_catalog_items_users_UserId",
                table: "job_catalog_items");

            migrationBuilder.DropForeignKey(
                name: "FK_job_financial_settings_users_UserId",
                table: "job_financial_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_job_financial_snapshots_users_UserId",
                table: "job_financial_snapshots");

            migrationBuilder.DropForeignKey(
                name: "FK_job_interview_suggestions_users_UserId",
                table: "job_interview_suggestions");

            migrationBuilder.DropForeignKey(
                name: "FK_job_interviews_users_UserId",
                table: "job_interviews");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_copy_batches_users_UserId",
                table: "job_listing_copy_batches");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_identities_users_UserId",
                table: "job_listing_identities");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_projections_users_UserId",
                table: "job_listing_projections");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_status_events_users_UserId",
                table: "job_listing_status_events");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_status_states_users_UserId",
                table: "job_listing_status_states");

            migrationBuilder.DropForeignKey(
                name: "FK_job_pipeline_entries_users_UserId",
                table: "job_pipeline_entries");

            migrationBuilder.DropForeignKey(
                name: "FK_job_profile_statistics_snapshots_users_UserId",
                table: "job_profile_statistics_snapshots");

            migrationBuilder.DropForeignKey(
                name: "FK_job_resume_generations_users_UserId",
                table: "job_resume_generations");

            migrationBuilder.DropForeignKey(
                name: "FK_job_resume_settings_users_UserId",
                table: "job_resume_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_job_sheet_sync_states_users_UserId",
                table: "job_sheet_sync_states");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_connections_users_UserId",
                table: "jobright_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_fetch_runs_users_UserId",
                table: "jobright_fetch_runs");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_seen_jobs_users_UserId",
                table: "jobright_seen_jobs");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_action_logs_users_UserId",
                table: "mail_check_action_logs");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_processed_messages_users_UserId",
                table: "mail_check_processed_messages");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_scan_states_users_UserId",
                table: "mail_check_scan_states");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_settings_users_UserId",
                table: "mail_check_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_usage_hours_users_UserId",
                table: "mail_check_usage_hours");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_connections_users_UserId",
                table: "mail_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_pipeline_automations_users_UserId",
                table: "pipeline_automations");

            migrationBuilder.AddColumn<bool>(
                name: "IsSuperAdmin",
                table: "users",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.AddColumn<Guid>(
                name: "LastGroupId",
                table: "users",
                type: "uuid",
                nullable: true);

            migrationBuilder.AddColumn<Guid>(
                name: "GroupId",
                table: "microsoft_client_credentials",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.AddColumn<Guid>(
                name: "GroupId",
                table: "google_client_credentials",
                type: "uuid",
                nullable: false,
                defaultValue: new Guid("00000000-0000-0000-0000-000000000000"));

            migrationBuilder.CreateTable(
                name: "groups",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    Name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    Slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    TimeZoneId = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_groups", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "impersonation_sessions",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    SuperAdminId = table.Column<Guid>(type: "uuid", nullable: false),
                    TargetUserId = table.Column<Guid>(type: "uuid", nullable: false),
                    GroupId = table.Column<Guid>(type: "uuid", nullable: true),
                    StartedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    ExpiresAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    EndedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true),
                    EndReason = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Ip = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_impersonation_sessions", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "group_memberships",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    GroupId = table.Column<Guid>(type: "uuid", nullable: false),
                    UserId = table.Column<Guid>(type: "uuid", nullable: false),
                    Role = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    PermissionOverrides = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    CreatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_group_memberships", x => x.Id);
                    table.ForeignKey(
                        name: "FK_group_memberships_groups_GroupId",
                        column: x => x.GroupId,
                        principalTable: "groups",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_group_memberships_users_UserId",
                        column: x => x.UserId,
                        principalTable: "users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "impersonation_audit_entries",
                columns: table => new
                {
                    Id = table.Column<long>(type: "bigint", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityAlwaysColumn),
                    SessionId = table.Column<Guid>(type: "uuid", nullable: false),
                    Method = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    Path = table.Column<string>(type: "character varying(400)", maxLength: 400, nullable: false),
                    StatusCode = table.Column<int>(type: "integer", nullable: false),
                    At = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_impersonation_audit_entries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_impersonation_audit_entries_impersonation_sessions_SessionId",
                        column: x => x.SessionId,
                        principalTable: "impersonation_sessions",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            // ADR 061: re-own every existing row in place. The Flexis group takes the owner's user id as its own id, so
            // the data tables' UserId values are already valid group ids; only their foreign keys move from users to
            // groups (dropped above, added below). No row is copied or deleted.
            migrationBuilder.Sql(MoveDataToGroupsSql);

            migrationBuilder.DropColumn(
                name: "Role",
                table: "users");

            migrationBuilder.CreateIndex(
                name: "IX_users_LastGroupId",
                table: "users",
                column: "LastGroupId");

            migrationBuilder.CreateIndex(
                name: "IX_microsoft_client_credentials_GroupId",
                table: "microsoft_client_credentials",
                column: "GroupId");

            migrationBuilder.CreateIndex(
                name: "IX_google_client_credentials_GroupId",
                table: "google_client_credentials",
                column: "GroupId");

            migrationBuilder.CreateIndex(
                name: "IX_group_memberships_GroupId_UserId",
                table: "group_memberships",
                columns: new[] { "GroupId", "UserId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_group_memberships_UserId",
                table: "group_memberships",
                column: "UserId");

            migrationBuilder.CreateIndex(
                name: "IX_groups_Slug",
                table: "groups",
                column: "Slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_impersonation_audit_entries_SessionId_At",
                table: "impersonation_audit_entries",
                columns: new[] { "SessionId", "At" });

            migrationBuilder.CreateIndex(
                name: "IX_impersonation_sessions_StartedAt",
                table: "impersonation_sessions",
                column: "StartedAt");

            migrationBuilder.AddForeignKey(
                name: "FK_ai_api_keys_groups_UserId",
                table: "ai_api_keys",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ai_usage_events_groups_UserId",
                table: "ai_usage_events",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_desktop_mail_events_groups_UserId",
                table: "desktop_mail_events",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_google_client_credentials_groups_GroupId",
                table: "google_client_credentials",
                column: "GroupId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_google_connections_groups_UserId",
                table: "google_connections",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_application_logs_groups_UserId",
                table: "job_application_logs",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_catalog_items_groups_UserId",
                table: "job_catalog_items",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_financial_settings_groups_UserId",
                table: "job_financial_settings",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_financial_snapshots_groups_UserId",
                table: "job_financial_snapshots",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_interview_suggestions_groups_UserId",
                table: "job_interview_suggestions",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_interviews_groups_UserId",
                table: "job_interviews",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_copy_batches_groups_UserId",
                table: "job_listing_copy_batches",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_identities_groups_UserId",
                table: "job_listing_identities",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_projections_groups_UserId",
                table: "job_listing_projections",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_status_events_groups_UserId",
                table: "job_listing_status_events",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_status_states_groups_UserId",
                table: "job_listing_status_states",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_pipeline_entries_groups_UserId",
                table: "job_pipeline_entries",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_profile_statistics_snapshots_groups_UserId",
                table: "job_profile_statistics_snapshots",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_resume_generations_groups_UserId",
                table: "job_resume_generations",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_resume_settings_groups_UserId",
                table: "job_resume_settings",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_sheet_sync_states_groups_UserId",
                table: "job_sheet_sync_states",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_connections_groups_UserId",
                table: "jobright_connections",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_fetch_runs_groups_UserId",
                table: "jobright_fetch_runs",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_seen_jobs_groups_UserId",
                table: "jobright_seen_jobs",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_action_logs_groups_UserId",
                table: "mail_check_action_logs",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_processed_messages_groups_UserId",
                table: "mail_check_processed_messages",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_scan_states_groups_UserId",
                table: "mail_check_scan_states",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_settings_groups_UserId",
                table: "mail_check_settings",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_usage_hours_groups_UserId",
                table: "mail_check_usage_hours",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_connections_groups_UserId",
                table: "mail_connections",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_microsoft_client_credentials_groups_GroupId",
                table: "microsoft_client_credentials",
                column: "GroupId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_pipeline_automations_groups_UserId",
                table: "pipeline_automations",
                column: "UserId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_users_groups_LastGroupId",
                table: "users",
                column: "LastGroupId",
                principalTable: "groups",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_ai_api_keys_groups_UserId",
                table: "ai_api_keys");

            migrationBuilder.DropForeignKey(
                name: "FK_ai_usage_events_groups_UserId",
                table: "ai_usage_events");

            migrationBuilder.DropForeignKey(
                name: "FK_desktop_mail_events_groups_UserId",
                table: "desktop_mail_events");

            migrationBuilder.DropForeignKey(
                name: "FK_google_client_credentials_groups_GroupId",
                table: "google_client_credentials");

            migrationBuilder.DropForeignKey(
                name: "FK_google_connections_groups_UserId",
                table: "google_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_job_application_logs_groups_UserId",
                table: "job_application_logs");

            migrationBuilder.DropForeignKey(
                name: "FK_job_catalog_items_groups_UserId",
                table: "job_catalog_items");

            migrationBuilder.DropForeignKey(
                name: "FK_job_financial_settings_groups_UserId",
                table: "job_financial_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_job_financial_snapshots_groups_UserId",
                table: "job_financial_snapshots");

            migrationBuilder.DropForeignKey(
                name: "FK_job_interview_suggestions_groups_UserId",
                table: "job_interview_suggestions");

            migrationBuilder.DropForeignKey(
                name: "FK_job_interviews_groups_UserId",
                table: "job_interviews");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_copy_batches_groups_UserId",
                table: "job_listing_copy_batches");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_identities_groups_UserId",
                table: "job_listing_identities");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_projections_groups_UserId",
                table: "job_listing_projections");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_status_events_groups_UserId",
                table: "job_listing_status_events");

            migrationBuilder.DropForeignKey(
                name: "FK_job_listing_status_states_groups_UserId",
                table: "job_listing_status_states");

            migrationBuilder.DropForeignKey(
                name: "FK_job_pipeline_entries_groups_UserId",
                table: "job_pipeline_entries");

            migrationBuilder.DropForeignKey(
                name: "FK_job_profile_statistics_snapshots_groups_UserId",
                table: "job_profile_statistics_snapshots");

            migrationBuilder.DropForeignKey(
                name: "FK_job_resume_generations_groups_UserId",
                table: "job_resume_generations");

            migrationBuilder.DropForeignKey(
                name: "FK_job_resume_settings_groups_UserId",
                table: "job_resume_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_job_sheet_sync_states_groups_UserId",
                table: "job_sheet_sync_states");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_connections_groups_UserId",
                table: "jobright_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_fetch_runs_groups_UserId",
                table: "jobright_fetch_runs");

            migrationBuilder.DropForeignKey(
                name: "FK_jobright_seen_jobs_groups_UserId",
                table: "jobright_seen_jobs");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_action_logs_groups_UserId",
                table: "mail_check_action_logs");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_processed_messages_groups_UserId",
                table: "mail_check_processed_messages");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_scan_states_groups_UserId",
                table: "mail_check_scan_states");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_settings_groups_UserId",
                table: "mail_check_settings");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_check_usage_hours_groups_UserId",
                table: "mail_check_usage_hours");

            migrationBuilder.DropForeignKey(
                name: "FK_mail_connections_groups_UserId",
                table: "mail_connections");

            migrationBuilder.DropForeignKey(
                name: "FK_microsoft_client_credentials_groups_GroupId",
                table: "microsoft_client_credentials");

            migrationBuilder.DropForeignKey(
                name: "FK_pipeline_automations_groups_UserId",
                table: "pipeline_automations");

            migrationBuilder.DropForeignKey(
                name: "FK_users_groups_LastGroupId",
                table: "users");

            migrationBuilder.DropTable(
                name: "group_memberships");

            migrationBuilder.DropTable(
                name: "impersonation_audit_entries");

            migrationBuilder.DropTable(
                name: "groups");

            migrationBuilder.DropTable(
                name: "impersonation_sessions");

            migrationBuilder.DropIndex(
                name: "IX_users_LastGroupId",
                table: "users");

            migrationBuilder.DropIndex(
                name: "IX_microsoft_client_credentials_GroupId",
                table: "microsoft_client_credentials");

            migrationBuilder.DropIndex(
                name: "IX_google_client_credentials_GroupId",
                table: "google_client_credentials");

            migrationBuilder.DropColumn(
                name: "IsSuperAdmin",
                table: "users");

            migrationBuilder.DropColumn(
                name: "LastGroupId",
                table: "users");

            migrationBuilder.DropColumn(
                name: "GroupId",
                table: "microsoft_client_credentials");

            migrationBuilder.DropColumn(
                name: "GroupId",
                table: "google_client_credentials");

            migrationBuilder.AddColumn<string>(
                name: "Role",
                table: "users",
                type: "character varying(32)",
                maxLength: 32,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddForeignKey(
                name: "FK_ai_api_keys_users_UserId",
                table: "ai_api_keys",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_ai_usage_events_users_UserId",
                table: "ai_usage_events",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_desktop_mail_events_users_UserId",
                table: "desktop_mail_events",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_google_connections_users_UserId",
                table: "google_connections",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_application_logs_users_UserId",
                table: "job_application_logs",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_catalog_items_users_UserId",
                table: "job_catalog_items",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_financial_settings_users_UserId",
                table: "job_financial_settings",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_financial_snapshots_users_UserId",
                table: "job_financial_snapshots",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_interview_suggestions_users_UserId",
                table: "job_interview_suggestions",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_interviews_users_UserId",
                table: "job_interviews",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_copy_batches_users_UserId",
                table: "job_listing_copy_batches",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_identities_users_UserId",
                table: "job_listing_identities",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_projections_users_UserId",
                table: "job_listing_projections",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_status_events_users_UserId",
                table: "job_listing_status_events",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_listing_status_states_users_UserId",
                table: "job_listing_status_states",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_pipeline_entries_users_UserId",
                table: "job_pipeline_entries",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_profile_statistics_snapshots_users_UserId",
                table: "job_profile_statistics_snapshots",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_resume_generations_users_UserId",
                table: "job_resume_generations",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_resume_settings_users_UserId",
                table: "job_resume_settings",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_job_sheet_sync_states_users_UserId",
                table: "job_sheet_sync_states",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_connections_users_UserId",
                table: "jobright_connections",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_fetch_runs_users_UserId",
                table: "jobright_fetch_runs",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_jobright_seen_jobs_users_UserId",
                table: "jobright_seen_jobs",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_action_logs_users_UserId",
                table: "mail_check_action_logs",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_processed_messages_users_UserId",
                table: "mail_check_processed_messages",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_scan_states_users_UserId",
                table: "mail_check_scan_states",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_settings_users_UserId",
                table: "mail_check_settings",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_check_usage_hours_users_UserId",
                table: "mail_check_usage_hours",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_mail_connections_users_UserId",
                table: "mail_connections",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);

            migrationBuilder.AddForeignKey(
                name: "FK_pipeline_automations_users_UserId",
                table: "pipeline_automations",
                column: "UserId",
                principalTable: "users",
                principalColumn: "Id",
                onDelete: ReferentialAction.Cascade);
        }
    }
}
