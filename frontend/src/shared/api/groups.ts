import { deleteJson, deleteRequest, getJson, postJson, putJson } from "@/shared/api/client";
import type { DesktopDevice } from "@/shared/api/desktop";
import type {
  AccessLevel,
  AdminGroup,
  AdminUser,
  GroupRole,
  GroupSettings,
  ImpersonationEntry,
  ImpersonationSession,
  ImpersonationStart,
  GroupRoleInfo,
  MemberDto,
  PermissionArea,
  PermissionCatalog,
  SaveRoleRequest,
  TabLevels,
} from "@/shared/types/groups";

// ---- The active group (its Admins) ---------------------------------------------------------------------------

export const groupMembersQueryKey = ["group", "members"] as const;
export const groupSettingsQueryKey = ["group", "settings"] as const;

export function getGroupSettings(): Promise<GroupSettings> {
  return getJson<GroupSettings>("/api/group/settings");
}

export function updateGroupSettings(request: { name: string; timeZoneId: string | null }): Promise<GroupSettings> {
  return putJson<GroupSettings>("/api/group/settings", request);
}

export function listMembers(): Promise<MemberDto[]> {
  return getJson<MemberDto[]>("/api/group/members");
}

/** Built-in role, or "Custom" with the custom role's id (ADR 066). */
export type RoleChoice = { role: GroupRole; customRoleId?: string | null };

export function addExistingMember(request: { email: string } & RoleChoice): Promise<MemberDto> {
  return postJson<MemberDto>("/api/group/members", request);
}

export function createMember(request: {
  email: string;
  displayName: string;
  password: string;
} & RoleChoice): Promise<MemberDto> {
  return postJson<MemberDto>("/api/group/members/new", request);
}

export function updateMember(
  userId: string,
  request: RoleChoice & { overrides: Partial<Record<PermissionArea, AccessLevel>>; tabOverrides?: TabLevels },
): Promise<MemberDto> {
  return putJson<MemberDto>(`/api/group/members/${userId}`, request);
}

export function removeMember(userId: string): Promise<void> {
  return deleteRequest(`/api/group/members/${userId}`);
}

// ---- Roles and the permission catalog (ADR 066) --------------------------------------------------------------------

export const groupRolesQueryKey = ["group", "roles"] as const;
export const permissionCatalogQueryKey = ["group", "permission-catalog"] as const;

export function getPermissionCatalog(): Promise<PermissionCatalog> {
  return getJson<PermissionCatalog>("/api/group/permission-catalog");
}

export function listGroupRoles(): Promise<GroupRoleInfo[]> {
  return getJson<GroupRoleInfo[]>("/api/group/roles");
}

export function createGroupRole(request: SaveRoleRequest): Promise<GroupRoleInfo> {
  return postJson<GroupRoleInfo>("/api/group/roles", request);
}

export function updateGroupRole(id: string, request: SaveRoleRequest): Promise<GroupRoleInfo> {
  return putJson<GroupRoleInfo>(`/api/group/roles/${id}`, request);
}

/** reassignTo: "User", "Viewer" or another custom role's id; required while members have the role. */
export function deleteGroupRole(id: string, reassignTo?: string | null): Promise<void> {
  const query = reassignTo ? `?reassignTo=${encodeURIComponent(reassignTo)}` : "";
  return deleteRequest(`/api/group/roles/${id}${query}`);
}

export const memberDevicesQueryKey = (userId: string) => ["group", "members", userId, "devices"] as const;

export function listMemberDevices(userId: string): Promise<DesktopDevice[]> {
  return getJson<DesktopDevice[]>(`/api/group/members/${userId}/devices`);
}

export function revokeMemberDevice(userId: string, deviceId: string): Promise<void> {
  return deleteRequest(`/api/group/members/${userId}/devices/${deviceId}`);
}

// ---- Super Admin ----------------------------------------------------------------------------------------------

export const adminGroupsQueryKey = ["admin", "groups"] as const;
export const adminUsersQueryKey = ["admin", "users"] as const;
export const impersonationSessionsQueryKey = ["admin", "impersonation"] as const;

export function listAdminGroups(): Promise<AdminGroup[]> {
  return getJson<AdminGroup[]>("/api/admin/groups");
}

export function createGroup(request: { name: string; timeZoneId: string | null }): Promise<AdminGroup> {
  return postJson<AdminGroup>("/api/admin/groups", request);
}

export function updateGroup(id: string, request: { name: string; timeZoneId: string | null }): Promise<AdminGroup> {
  return putJson<AdminGroup>(`/api/admin/groups/${id}`, request);
}

export function deleteGroup(id: string): Promise<void> {
  return deleteRequest(`/api/admin/groups/${id}`);
}

export function listAdminUsers(): Promise<AdminUser[]> {
  return getJson<AdminUser[]>("/api/admin/users");
}

export function createAdminUser(request: {
  email: string;
  displayName: string;
  password: string;
  isSuperAdmin: boolean;
  groupId: string | null;
  role: GroupRole | null;
}): Promise<AdminUser> {
  return postJson<AdminUser>("/api/admin/users", request);
}

export function updateAdminUser(
  id: string,
  request: { displayName: string; isActive: boolean; isSuperAdmin: boolean; password: string | null },
): Promise<AdminUser> {
  return putJson<AdminUser>(`/api/admin/users/${id}`, request);
}

export function deleteAdminUser(id: string): Promise<void> {
  return deleteRequest(`/api/admin/users/${id}`);
}

export function setMembership(userId: string, groupId: string, role: GroupRole): Promise<AdminUser> {
  return putJson<AdminUser>(`/api/admin/users/${userId}/memberships/${groupId}`, { role });
}

export function removeMembership(userId: string, groupId: string): Promise<AdminUser> {
  return deleteJson<AdminUser>(`/api/admin/users/${userId}/memberships/${groupId}`);
}

export function startImpersonation(userId: string, groupId: string | null): Promise<ImpersonationStart> {
  return postJson<ImpersonationStart>(`/api/admin/users/${userId}/impersonate`, { groupId });
}

export function listImpersonationSessions(): Promise<ImpersonationSession[]> {
  return getJson<ImpersonationSession[]>("/api/admin/impersonation/sessions?take=200");
}

export function listImpersonationEntries(sessionId: string): Promise<ImpersonationEntry[]> {
  return getJson<ImpersonationEntry[]>(`/api/admin/impersonation/sessions/${sessionId}/entries`);
}
