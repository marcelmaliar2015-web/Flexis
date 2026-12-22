import { getJson, postJson, putJson } from "@/shared/api/client";
import type { SignInRequest, SignInResultDto } from "@/shared/types/auth";
import type { SessionDto } from "@/shared/types/groups";
import type { UserDto } from "@/shared/types/user";

export function signIn(request: SignInRequest): Promise<SignInResultDto> {
  return postJson<SignInResultDto>("/api/auth/sign-in", request);
}

/** The user, their groups, the active group with permissions, and impersonation (ADR 061). */
export function getSession(): Promise<SessionDto> {
  return getJson<SessionDto>("/api/auth/me");
}

export function switchActiveGroup(groupId: string): Promise<SessionDto> {
  return putJson<SessionDto>("/api/auth/active-group", { groupId });
}

export async function exitImpersonationOnServer(): Promise<void> {
  await postJson<unknown>("/api/auth/impersonation/exit", {}).catch(() => undefined);
}

export type UpdateCurrentUserRequest = {
  displayName: string;
  password: string | null;
  timeZoneId: string;
};

export function updateCurrentUser(request: UpdateCurrentUserRequest): Promise<UserDto> {
  return putJson<UserDto>("/api/auth/me", request);
}
