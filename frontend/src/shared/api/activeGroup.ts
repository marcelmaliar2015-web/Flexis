/**
 * The group this browser tab works in (ADR 061). Sent as X-Flexis-Group on every API call. Kept per tab
 * (sessionStorage) so two tabs can work in two groups; the last choice is remembered for new tabs (localStorage).
 */
const tabKey = "flexis.activeGroup";
const lastKey = "flexis.lastGroup";

let activeGroupId: string | null = readInitial();

function readInitial(): string | null {
  try {
    return window.sessionStorage.getItem(tabKey) ?? window.localStorage.getItem(lastKey);
  } catch {
    return null;
  }
}

export function getActiveGroupId(): string | null {
  return activeGroupId;
}

export function setActiveGroupId(groupId: string | null): void {
  activeGroupId = groupId;
  try {
    if (groupId) {
      window.sessionStorage.setItem(tabKey, groupId);
      window.localStorage.setItem(lastKey, groupId);
    } else {
      window.sessionStorage.removeItem(tabKey);
    }
  } catch {
    // Storage can be unavailable (private mode); the in-memory value still works for this tab.
  }
}
