import type { UserDto } from "@/shared/types/user";

/** Group roles (ADR 061). Super Admin is a user flag, not a group role. "Custom" = a group's own named role (ADR 066). */
export type GroupRole = "Admin" | "User" | "Viewer" | "Custom";

/** The roles every group has (read-only). */
export type BuiltInRole = Exclude<GroupRole, "Custom">;

export type PermissionArea =
  | "JobApplication"
  | "MailCheck"
  | "Statistics"
  | "Automation"
  | "Usage"
  | "Logs"
  | "Integrations";

export type AccessLevel = "Hidden" | "View" | "Edit";

export type Permissions = Record<PermissionArea, AccessLevel>;

export const permissionAreas: PermissionArea[] = [
  "JobApplication",
  "MailCheck",
  "Statistics",
  "Automation",
  "Usage",
  "Logs",
  "Integrations",
];

export const permissionAreaLabels: Record<PermissionArea, string> = {
  JobApplication: "Job Application",
  MailCheck: "Mail Check",
  Statistics: "Statistics",
  Automation: "Automation",
  Usage: "Usage",
  Logs: "Logs",
  Integrations: "Integrations",
};

export const permissionAreaHints: Record<PermissionArea, string> = {
  JobApplication: "Profiles, sources, pipeline, resumes, interviews, financial",
  MailCheck: "Inbox, labels, mail actions, Mail Check settings",
  Statistics: "Statistics page",
  Automation: "Schedules, automatic runs and job fetch feeds",
  Usage: "AI usage and costs",
  Logs: "Job Application and Mail Check logs",
  Integrations: "Google, Microsoft, AI keys, jobright session, group settings",
};

export const groupRoles: BuiltInRole[] = ["Admin", "User", "Viewer"];

/** Role defaults, same as the server (GroupPermissions.Default). A custom role's levels come from its definition. */
export function defaultAccess(role: GroupRole, area: PermissionArea): AccessLevel {
  if (role === "Admin") {
    return "Edit";
  }
  if (role === "User") {
    return area === "Integrations" ? "View" : "Edit";
  }
  if (role === "Viewer") {
    return area === "Integrations" ? "Hidden" : "View";
  }
  return "Hidden";
}

const accessRank: Record<AccessLevel, number> = { Hidden: 0, View: 1, Edit: 2 };

export function minAccess(left: AccessLevel, right: AccessLevel): AccessLevel {
  return accessRank[left] <= accessRank[right] ? left : right;
}

/** "JobApplication.interviews" (ADR 066). */
export type TabId = `${PermissionArea}.${string}`;

export function tabId(area: PermissionArea, key: string): TabId {
  return `${area}.${key}`;
}

/** Tab caps or effective tab levels by tab id. A tab that is not listed follows its page. */
export type TabLevels = Partial<Record<string, AccessLevel>>;

export type PermissionTabInfo = { id: TabId; key: string; label: string; description: string };

export type PermissionAreaInfo = { area: PermissionArea; label: string; tabs: PermissionTabInfo[] };

/** GET /api/group/permission-catalog: the server's list of areas and their tabs. */
export type PermissionCatalog = { areas: PermissionAreaInfo[] };

/** A built-in role (id null, read-only) or one of the group's custom roles. */
export type GroupRoleInfo = {
  id: string | null;
  role: GroupRole;
  name: string;
  description: string;
  isBuiltIn: boolean;
  areas: Permissions;
  tabs: TabLevels;
  memberCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

export type SaveRoleRequest = {
  name: string;
  description: string;
  areas: Permissions;
  tabs: TabLevels;
};

export type GroupSummary = {
  id: string;
  name: string;
  slug: string;
  role: GroupRole | null;
  isMember: boolean;
  roleName?: string | null;
};

export type ActiveGroup = {
  id: string;
  name: string;
  slug: string;
  timeZoneId: string;
  role: GroupRole | null;
  isGroupAdmin: boolean;
  permissions: Permissions;
  /** Effective level of every tab (ADR 066); a missing tab follows its area. */
  tabPermissions?: TabLevels;
  customRoleId?: string | null;
  roleName?: string | null;
};

export type ImpersonationInfo = {
  sessionId: string;
  impersonatorId: string;
  impersonatorName: string;
  startedAt: string;
  expiresAt: string;
};

export type SessionDto = {
  user: UserDto;
  isSuperAdmin: boolean;
  groups: GroupSummary[];
  activeGroup: ActiveGroup | null;
  impersonation: ImpersonationInfo | null;
};

export type MemberDto = {
  userId: string;
  email: string;
  displayName: string;
  isActive: boolean;
  isSuperAdmin: boolean;
  role: GroupRole;
  overrides: Partial<Permissions>;
  effective: Permissions;
  joinedAt: string;
  customRoleId: string | null;
  roleName: string;
  tabOverrides: TabLevels;
  effectiveTabs: TabLevels;
};

export type GroupSettings = {
  id: string;
  name: string;
  slug: string;
  timeZoneId: string;
  isFlexis: boolean;
};

export type AdminGroup = {
  id: string;
  name: string;
  slug: string;
  timeZoneId: string;
  isFlexis: boolean;
  memberCount: number;
  createdAt: string;
};

export type AdminMembership = { groupId: string; groupName: string; role: GroupRole; roleName?: string | null };

export type AdminUser = {
  id: string;
  email: string;
  displayName: string;
  isActive: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  memberships: AdminMembership[];
};

export type ImpersonationStart = {
  accessToken: string;
  sessionId: string;
  expiresAt: string;
  groupId: string | null;
};

export type ImpersonationSession = {
  id: string;
  superAdminId: string;
  superAdminName: string;
  targetUserId: string;
  targetName: string;
  groupId: string | null;
  groupName: string;
  startedAt: string;
  expiresAt: string;
  endedAt: string | null;
  status: "active" | "exit" | "expired" | string;
  ip: string;
  requestCount: number;
};

export type ImpersonationEntry = { method: string; path: string; statusCode: number; at: string };
