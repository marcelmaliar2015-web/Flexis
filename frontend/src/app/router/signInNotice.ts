/**
 * Why the user lands on the sign-in page (shown as a slim banner above the form, ADR 062).
 * Set right before the session ends; the sign-in route reads it once.
 */
export type SignInNoticeKind = "signed-out" | "session-expired" | "impersonation-ended";

const storageKey = "flexis.signInNotice";

export function isSignInNoticeKind(value: unknown): value is SignInNoticeKind {
  return value === "signed-out" || value === "session-expired" || value === "impersonation-ended";
}

export function setPendingSignInNotice(kind: SignInNoticeKind): void {
  try {
    window.sessionStorage.setItem(storageKey, kind);
  } catch {
    // Private mode: the banner is just not shown.
  }
}

export function peekPendingSignInNotice(): SignInNoticeKind | null {
  try {
    const value = window.sessionStorage.getItem(storageKey);
    return isSignInNoticeKind(value) ? value : null;
  } catch {
    return null;
  }
}

export function clearPendingSignInNotice(): void {
  try {
    window.sessionStorage.removeItem(storageKey);
  } catch {
    // Nothing to clear.
  }
}
