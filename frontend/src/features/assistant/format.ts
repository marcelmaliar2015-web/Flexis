/** "just now", "5 min ago", "3 days ago", "Mar 4" (older than ~5 weeks). */
export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string | null {
  if (!iso) {
    return null;
  }
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) {
    return null;
  }
  const seconds = Math.round((now.getTime() - at.getTime()) / 1000);
  if (seconds < 45) {
    return "just now";
  }
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) {
    return `${minutes} min ago`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `${hours} h ago`;
  }
  const days = Math.round(hours / 24);
  if (days === 1) {
    return "yesterday";
  }
  if (days < 35) {
    return `${days} days ago`;
  }
  return at.toLocaleDateString(undefined, { month: "short", day: "numeric", year: at.getFullYear() === now.getFullYear() ? undefined : "numeric" });
}

export function shortDate(iso: string | null | undefined): string {
  if (!iso) {
    return "";
  }
  const at = new Date(iso);
  return Number.isNaN(at.getTime()) ? "" : at.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

export function sourceLabel(source: string): string {
  if (source === "search-base") {
    return "Search base";
  }
  if (source.startsWith("profile-archive")) {
    const tab = source.split(":")[1];
    return tab ? `Archive · ${tab}` : "Archive";
  }
  if (source === "id-record") {
    return "Removed from sheet";
  }
  return "Profile";
}

export function isHttpUrl(value: string | null | undefined): value is string {
  if (!value) {
    return false;
  }
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

/** Platform-aware modifier label (⌘ on Apple, Ctrl elsewhere). */
export const modKey =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent) ? "⌘" : "Ctrl";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function formatUsd(value: number): string {
  if (value <= 0) {
    return "$0";
  }
  return value < 0.01 ? `$${value.toFixed(4)}` : `$${value.toFixed(3)}`;
}
