/**
 * The profile last picked on any Job Application page (Applications, Resume, Profile info, new pipeline). Kept in
 * this browser so a refresh or a trip to another page doesn't fall back to the first profile alphabetically.
 */
const KEY = "flexis.jobApplication.profile";

export function readRememberedProfile(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function rememberProfile(profileId: string | null | undefined): void {
  if (!profileId) {
    return;
  }
  try {
    localStorage.setItem(KEY, profileId);
  } catch {
    // Storage blocked: the choice just isn't remembered.
  }
}

/** The remembered profile when it is still one of <paramref name="ids"/>, else the first. */
export function pickProfile(ids: string[]): string {
  const remembered = readRememberedProfile();
  return remembered && ids.includes(remembered) ? remembered : (ids[0] ?? "");
}
