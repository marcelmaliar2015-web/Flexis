import type { UserDto } from "@/shared/types/user";

/** Group roles (ADR 061). Super Admin is a user flag, not a group role. */
export type GroupRole = "Admin" | "User" | "Viewer";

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

export const groupRoles: GroupRole[] = ["Admin", "User", "Viewer"];

/** Role defaults, same as the server (GroupPermissions.Default). */
export function defaultAccess(role: GroupRole, area: PermissionArea): AccessLevel {
  if (role === "Admin") {
    return "Edit";
  }
  if (role === "User") {
    return area === "Integrations" ? "View" : "Edit";
  }
  return area === "Integrations" ? "Hidden" : "View";
}

export type GroupSummary = {
  id: string;
  name: string;
  slug: string;
  role: GroupRole | null;
  isMember: boolean;
};

export type ActiveGroup = {
  id: string;
  name: string;
  slug: string;
  timeZoneId: string;
  role: GroupRole | null;
  isGroupAdmin: boolean;
  permissions: Permissions;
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

export type AdminMembership = { groupId: string; groupName: string; role: GroupRole };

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
