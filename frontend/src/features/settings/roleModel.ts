import type { RoleChoice } from "@/shared/api/groups";
import {
  defaultAccess,
  groupRoles,
  permissionAreas,
  type GroupRoleInfo,
  type MemberDto,
  type Permissions,
  type TabLevels,
} from "@/shared/types/groups";

/** Select value for a role: "Admin" | "User" | "Viewer" | "custom:<id>". */
export type RoleKey = string;

export function roleKeyOf(role: GroupRoleInfo): RoleKey {
  return role.id ? `custom:${role.id}` : role.role;
}

export function memberRoleKey(member: Pick<MemberDto, "role" | "customRoleId">): RoleKey {
  return member.role === "Custom" && member.customRoleId ? `custom:${member.customRoleId}` : member.role;
}

export function roleChoiceOf(key: RoleKey): RoleChoice {
  if (key.startsWith("custom:")) {
    return { role: "Custom", customRoleId: key.slice("custom:".length) };
  }
  return { role: key as RoleChoice["role"], customRoleId: null };
}

/** Built-in roles as the server describes them, for when the roles list is not loaded yet. */
export function fallbackRoles(): GroupRoleInfo[] {
  return groupRoles.map((role) => ({
    id: null,
    role,
    name: role,
    description: "",
    isBuiltIn: true,
    areas: Object.fromEntries(permissionAreas.map((area) => [area, defaultAccess(role, area)])) as Permissions,
    tabs: {},
    memberCount: 0,
    createdAt: null,
    updatedAt: null,
  }));
}

/** The role's own levels (before member overrides). */
export function roleBase(roles: GroupRoleInfo[], key: RoleKey): { areas: Permissions; tabs: TabLevels; name: string; isAdmin: boolean } {
  const found = roles.find((role) => roleKeyOf(role) === key) ?? fallbackRoles().find((role) => roleKeyOf(role) === key);
  if (!found) {
    return {
      areas: Object.fromEntries(permissionAreas.map((area) => [area, "Hidden"])) as Permissions,
      tabs: {},
      name: "Custom role",
      isAdmin: false,
    };
  }
  return { areas: { ...found.areas }, tabs: { ...found.tabs }, name: found.name, isAdmin: found.role === "Admin" };
}

export const builtInRoleDescriptions: Record<string, string> = {
  Admin: "Everything in the group, including members, roles and permissions.",
  User: "Works with everything; Integrations (clients, keys, sessions) is view only.",
  Viewer: "Looks at everything except Integrations; cannot change anything.",
};
