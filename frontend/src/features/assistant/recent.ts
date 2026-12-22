import type { AssistantJobHit } from "@/features/assistant/types";

const searchesKey = "flexis.assistant.recentSearches";
const viewedKey = "flexis.assistant.recentJobs";
const maxSearches = 6;
const maxViewed = 5;

export type ViewedJob = Pick<
  AssistantJobHit,
  "companyName" | "position" | "status" | "profile" | "listingId" | "link" | "resumeUrl" | "spreadsheetUrl"
> & { viewedAt: string };

function read<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, items: T[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Storage full or unavailable: recents are a convenience only.
  }
}

export function recentSearches(): string[] {
  return read<string>(searchesKey).filter((item) => typeof item === "string" && item.trim().length > 0);
}

export function rememberSearch(query: string) {
  const value = query.trim();
  if (value.length < 2) {
    return;
  }
  const items = recentSearches().filter((item) => item.toLowerCase() !== value.toLowerCase());
  write(searchesKey, [value, ...items].slice(0, maxSearches));
}

export function forgetSearches() {
  write<string>(searchesKey, []);
}

export function recentJobs(): ViewedJob[] {
  return read<ViewedJob>(viewedKey).filter((item) => item && typeof item.companyName === "string");
}

export function rememberJob(job: AssistantJobHit) {
  const key = (item: Pick<ViewedJob, "listingId" | "link" | "companyName" | "position">) =>
    item.listingId || `${item.link}|${item.companyName}|${item.position}`;
  const entry: ViewedJob = {
    companyName: job.companyName,
    position: job.position,
    status: job.status,
    profile: job.profile,
    listingId: job.listingId,
    link: job.link,
    resumeUrl: job.resumeUrl,
    spreadsheetUrl: job.spreadsheetUrl,
    viewedAt: new Date().toISOString(),
  };
  const items = recentJobs().filter((item) => key(item) !== key(entry));
  write(viewedKey, [entry, ...items].slice(0, maxViewed));
}
