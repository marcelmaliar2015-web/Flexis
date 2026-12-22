const storageKey = "flexis.accessToken";

export function readStoredAccessToken(): string | null {
  return window.localStorage.getItem(storageKey);
}

export function writeStoredAccessToken(token: string | null): void {
  if (token) {
    window.localStorage.setItem(storageKey, token);
    return;
  }

  window.localStorage.removeItem(storageKey);
}

/** The Super Admin's own session, kept while they view the app as someone else (ADR 061). */
const originalKey = "flexis.originalSession";

export type OriginalSession = { token: string; groupId: string | null };

export function readOriginalSession(): OriginalSession | null {
  try {
    const raw = window.localStorage.getItem(originalKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<OriginalSession>;
    return typeof parsed.token === "string" ? { token: parsed.token, groupId: parsed.groupId ?? null } : null;
  } catch {
    return null;
  }
}

export function writeOriginalSession(session: OriginalSession): void {
  window.localStorage.setItem(originalKey, JSON.stringify(session));
}

export function clearOriginalSession(): void {
  window.localStorage.removeItem(originalKey);
}
