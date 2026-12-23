# ADR 066: Tab permissions and custom roles

Status: accepted (2026-12-23)

Extends [ADR 061](061-groups-roles-permissions.md).

## Context

ADR 061 gives each member a role (Admin, User, Viewer) and per-area overrides (Hidden / View / Edit for seven
areas). Group Admins asked for two more things:

- **Tab permissions**: give access to a page but not to every tab on it (for example Job Application without
  Financial, or Mail Check where only the Check tab is view only).
- **Custom roles**: named roles of their own ("Recruiter", "Finance") instead of repeating the same overrides on
  every member.

## Decision

### Tab catalog

`PermissionTabs` (Domain) is the single list of tabs that can get their own level. Each tab has the area, a key equal
to the page's `?tab=` value, a label and a description; its id is `Area.key` (`JobApplication.interviews`). The web app
reads it from `GET /api/group/permission-catalog` (any member) and renders the editor from it.

| Area            | Tabs (key)                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------- |
| Job Application | operations (Pipeline), applications, interviews, profiles, resume, sources, search, financial |
| Mail Check      | need-action, inbox (Pinned), deleted, check                                                 |
| Statistics      | overview, trends, applications, jobright (Job fetch), mail-check                            |
| Automation      | sources, pipelines, mail, unlock (Status unlock)                                            |
| Usage           | overview, mail-check, resume, breakdown, keys, log                                          |
| Logs            | job-application, mail-check                                                                 |
| Integrations    | none (it has no page with tabs; Settings tabs follow the area)                              |

A new page tab is added to the catalog and to the page in the same change; until then it simply follows its area.

### Levels and resolution

A tab entry is a **cap**: `effective tab = min(effective area, cap)`. No entry means "same as page", which equals a
cap of Edit, so a tab can only narrow its page, never widen it. A Hidden area hides all its tabs. Group Admins (and a
Super Admin) have Edit on every area and tab; overrides never apply to them (unchanged from ADR 061).

```
area level = member area override  ?? role area level
tab cap    = member tab override   ?? role tab cap ?? Edit
tab level  = min(area level, tab cap)
```

Built-in roles have no tab caps. A member's tab override of Edit lifts a narrower cap of their custom role back to the
page level ("Same as page" in the member editor); without a role cap it changes nothing and is dropped.

### Storage format (backward compatible)

`group_memberships.PermissionOverrides` keeps the ADR 061 format and adds tab entries:
`JobApplication=Edit;MailCheck=View;JobApplication.financial=Hidden`. Area entries come first (enum order), then tabs
(catalog order). Strings written before this ADR contain only area entries and parse exactly as before (same tolerant
parsing: unknown names or levels are ignored); `GroupPermissions.ParseOverrides` still returns the area part only. Only
real overrides are stored (equal to the role's own level or cap: dropped), so changing a role keeps applying. The
column grew from 500 to 2000 characters.

### Custom roles

- Table `group_roles`: Id, GroupId (cascade with the group), Name (2–40 characters, spaces collapsed), NameKey (lower
  case; unique per group, so names are unique ignoring case), Description (≤ 200), Permissions (same format; every area
  stored explicitly, tab caps of Edit left out), CreatedAt, UpdatedAt.
- Names equal to a built-in role (Admin, User, Viewer, Custom, Super Admin) are refused.
- `GroupRole.Custom` is a new role value; `group_memberships.CustomRoleId` (nullable, foreign key NO ACTION) says which
  custom role. A custom-role member is never a group Admin; their base levels are the role's, and their own overrides
  (areas and tabs) apply on top.
- Built-in roles stay, are listed with the custom roles (`GET /api/group/roles`, member counts) and are read-only.
- Group Admin only: `POST /api/group/roles`, `PUT /api/group/roles/{id}`, `DELETE /api/group/roles/{id}` (all refused
  while impersonating). Deleting a role in use answers 409 unless `?reassignTo=User|Viewer|<custom role id>` says where
  the members go (never Admin). Members are moved first, then the role is deleted.
- Changing a role changes the access of everyone who has it right away. "Duplicate" (from a built-in or custom role)
  is a web-app convenience that opens a new role pre-filled.
- The Super Admin pages keep built-in roles only; a custom-role membership shows its name there and is managed in the
  group's Members settings.

### Enforcement (server)

`[PermissionArea(area, Tab = "key")]` narrows a rule to one tab: the caller's level is the tab's effective level, then
the usual rules apply (GET/HEAD need View, others Edit, `Level` overrides, `ReadFrom` areas can still allow reads).
`AccessCoverage.Verify` stops the API from starting when a rule names a tab missing from the catalog (also a unit test).
Tab rules are only on endpoints that serve exactly one tab; shared data stays area-level so other tabs and pages keep
working.

| Endpoint(s)                                                                                       | Rule                        |
| ------------------------------------------------------------------------------------------------- | --------------------------- |
| `JobInterviewsController` (all: board, rows, create, update, status, delete, suggestions, rejection) | Job Application › interviews |
| `JobSearchController` (meta, search)                                                               | Job Application › search      |
| `JobFinancialController`: invoice draft, pay, invoices, undo, history                              | Job Application › financial   |
| `MailCheckController`: `GET inbox`                                                                 | Mail Check › inbox            |
| `MailCheckController`: `GET trash`                                                                 | Mail Check › deleted          |
| `MailCheckController`: `POST run` (manual check)                                                   | Mail Check › check            |
| `MailCheckController`: `GET logs`                                                                  | Logs › mail-check             |
| `AutomationController`: save pipeline schedule, run pipelines                                      | Automation › pipelines        |
| `AutomationController`: status unlocks (list, create, end, extend)                                 | Automation › unlock           |
| `JobFetchController`: every preset, feed and board change (create, update, duplicate, delete, run, preview, clear history, discover) | Automation › sources |

Area-level only (shared by several tabs or pages, hidden in the UI only): the financial board, financial defaults and
rates, pipeline and resume endpoints (used by the Pipeline tab, Automation, profiles and the dashboard), the
applications board (Statistics, dashboard), Mail Check need-action, settings, messages and insights (badges,
Statistics, mail reader), job fetch reads (Statistics, dashboard), Usage (one summary feeds every tab), Job
Application logs (dashboard), Statistics endpoints.

### Web app

- `GET /api/auth/me` adds `tabPermissions` (every catalog tab's effective level), `customRoleId` and `roleName` to the
  active group; group summaries and member rows carry the role name.
- `usePermissions()` gains `tabLevel`, `canViewTab`, `canEditTab`. `useTabAccess(area, tabs)` filters a page's tab
  bar; a URL naming a hidden tab falls back to the first allowed tab; a page whose tabs are all hidden shows the
  "not available" state. A View-only tab on an editable page shows a "View only" note, and the controls that already
  follow area View (Check all, pipeline schedules, job fetch editors) follow the tab level.
- Pages: Job Application, Mail Check, Statistics, Automation, Usage, Logs. The profile detail page follows the
  Profiles tab.
- Settings → Members has a Members / Roles switch. Roles lists built-in (locked) and custom roles with an access
  glyph per area, member counts and actions (view, edit, duplicate, delete with "move members to"). The role editor and
  the member permission editor share one matrix: rows are areas (Hidden / View / Edit), expandable to tabs (role: Same
  as page / View / Hidden; member: Role / Page / View / Hidden), with changed rows marked and the effective level of
  every tab shown. The member editor's role picker lists built-in and custom roles and shows an effective access
  summary.

### Migration `TabPermissionsCustomRoles`

Creates `group_roles`, adds `group_memberships.CustomRoleId` (index, foreign key NO ACTION so deleting a group can
cascade to both memberships and roles) and widens `PermissionOverrides` to 2000. No data changes: every existing
membership keeps its role and overrides, and with no tab entries every tab follows its area, so effective access is
identical. `Down` turns custom-role members into Viewers and strips tab entries before dropping the table.

## Consequences

- Admins can hand out page access without exposing every tab, and manage common permission sets by name.
- Server enforcement is per endpoint, not per tab: a hidden tab whose data is shared is hidden in the UI but its data
  can still be read through the area-level endpoints other tabs use. The table above is the authoritative list.
- The tab keys are part of the permission data. Renaming a page tab means renaming its catalog key and migrating
  stored entries (unknown entries are ignored, so the old setting would silently stop applying).
