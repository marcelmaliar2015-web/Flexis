# ADR 061: Groups, roles, per-area permissions and Super Admin impersonation

Status: accepted (2026-12-22)

## Context

Flexis had one global role per user (Admin, User, Viewer) and every row of work data (profiles, sheets, AI keys,
mailboxes, automations, logs, usage) belonged to a single user. In practice one admin owned everything; the other
accounts only looked at it. The user wants:

- **Groups** that own sheets, AI keys, OAuth clients, mailboxes and all configuration. People work inside a group;
  one person can be in several groups.
- **Roles per group**: Admin, User, Viewer, plus per-person, per-area overrides set by the group's Admins.
- A global **Super Admin** (the current owner account) who manages every group and user and can **impersonate**
  other users, with a clear way out. Group Admins cannot impersonate.
- A Flexis group that holds everything that exists today, without losing any data or credential.

## Decision

### Model

- `groups` (Id, Name, unique Slug, TimeZoneId, CreatedAt). The group with slug `flexis` is the Flexis group; it cannot
  be deleted.
- `group_memberships` (GroupId, UserId, Role = Admin | User | Viewer, PermissionOverrides, unique per pair).
- `users`: `Role` is removed; `IsSuperAdmin` and `LastGroupId` (the default group for new tabs) are added.
- `impersonation_sessions` and `impersonation_audit_entries` (no foreign keys, so the log survives deleted users).
- **Ownership:** every work-data table keeps its existing `UserId` column, which now holds the **owning group id**;
  its foreign key points to `groups` instead of `users`. The Flexis group is created with the **same id as the
  previous owner**, so no work-data row changes. Services and background workers are unchanged: they already work
  "per owner id", and the owner is now a group (workers iterate the distinct owner ids = groups).
- Stays per person: password, display name and display time zone, notification read/dismiss state and preferences,
  Flexis Desktop devices and pairings.
- Google and Microsoft OAuth client credentials gain `GroupId`. A group without its own client uses the Flexis
  group's (Settings → Group shows "uses the Flexis group's"). The configured fallback Microsoft secret
  (`Microsoft:ClientSecret`) is only used for the Flexis group.

### Permissions

Seven areas: Job Application, Mail Check, Statistics, Automation, Usage, Logs, Integrations (Google/Microsoft
clients, AI keys, jobright session, group settings). Levels: Hidden, View, Edit.

| Role   | Default                                         |
| ------ | ----------------------------------------------- |
| Admin  | Edit everywhere (overrides do not apply)        |
| User   | Edit everywhere, Integrations View              |
| Viewer | View everywhere, Integrations Hidden            |

Overrides are stored as `Area=Level;…`, only where they differ from the role default.

### Enforcement (server)

- The active group is sent per request in the header `X-Flexis-Group` (per browser tab). Without it the user's
  `LastGroupId` membership, else the earliest membership, is used. A group the user is not a member of answers 403;
  a Super Admin may open any group with Edit everywhere.
- One global MVC filter (`AccessFilter`) resolves the caller's `GroupAccess` once per request and applies the
  action's rule: `[PermissionArea(area, ReadFrom = …, Level = …)]` (GET/HEAD need View, other verbs Edit; `ReadFrom`
  lets other areas read shared data, e.g. Statistics reads applications), `[GroupScoped]`, `[UserScoped]`,
  `[GroupAdmin]`, `[SuperAdmin]`, `[NotWhileImpersonating]`.
- `AccessCoverage.Verify` runs at startup and fails the app if any authenticated controller action has no rule; a unit
  test checks the same.
- Controllers pass `CurrentGroupId()` where they passed the user id before.

### Impersonation

- Only a Super Admin, never of another Super Admin, never of an inactive account. Starting it creates a session row
  and issues a **1 hour** JWT for the target with claims `imp` (Super Admin id) and `imp_sid`. Each request checks the
  session is still active; exit or expiry ends it.
- Every non-GET request made while impersonating is recorded (`impersonation_audit_entries`: method, path, status).
- Blocked while impersonating: password change, member and administration changes, desktop pairing approval.
- The web app keeps the Super Admin's own token and group aside, shows a banner "Viewing as <name> (<group>) — Exit
  impersonation", and restores the original session on exit, on expiry, or on a 401, without signing in again.

### Web app

- `GET /api/auth/me` returns the user, memberships, active group with effective permissions, `isSuperAdmin` and the
  impersonation state.
- Group switcher in the top bar (more than one group, or a Super Admin). Hidden areas leave the menu and their pages
  show a "not available" notice; View areas show a "View only" strip and the main run buttons are disabled; 403 answers
  surface as a warning with the server's message.
- Settings: Account, API keys, Job Application, Mail Check, Devices, **Group** (name, time zone, clients),
  **Members** (group Admins: add existing/new account, role, per-area editor, devices, remove), **Administration**
  (Super Admin: groups, users, memberships, View as, impersonation log).
- Flexis Desktop receives mail events of every group where the user has at least View on Mail Check; its links open
  the right group (`?group=`).

### Migration `AddGroups`

Data-preserving, in one transaction:

1. Count rows per owner over all owner tables. The owner of the Flexis group is the Admin with the most rows
   (then oldest); the Flexis group gets that user's id and time zone; the owner becomes Super Admin.
2. Every existing user joins Flexis with their old role (the owner as Admin). Any other user who owns rows gets a
   personal group with their own id, so their rows stay theirs.
3. OAuth client credentials move to the Flexis group. `users.Role` is dropped only after this.
4. Foreign keys are re-pointed from `users` to `groups`.

Fresh installs: the seeder creates the Flexis group and makes the seeded admin Super Admin and Flexis Admin.

## Consequences

- Nothing moves on upgrade; the existing owner keeps all sheets, keys, clients, mailboxes and settings, now as the
  Flexis group, and becomes Super Admin.
- The column name `UserId` on work tables now means "group id"; this is documented here and in `GroupOwnedTables`
  rather than renamed (a rename would touch every query and the 1:1 id mapping makes it unnecessary).
- Existing JWTs keep working (the old role claim is ignored); clients must load `/api/auth/me`.
- Background workers can be switched off with `Workers:Enabled=false` (used by test instances).
- The migration's `Down` is not data-preserving; restore from backup to go back.
