import type { AppNotification } from "@/shared/api/notifications";

export type NotificationGroupId = "upcoming" | "today" | "yesterday" | "earlier";

export const notificationGroupLabels: Record<NotificationGroupId, string> = {
  upcoming: "Upcoming",
  today: "Today",
  yesterday: "Yesterday",
  earlier: "Earlier",
};

function dayKey(value: number, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(value);
  } catch {
    return new Date(value).toISOString().slice(0, 10);
  }
}

/** Splits items into Upcoming / Today / Yesterday / Earlier in the user's zone, keeping the server order. */
export function groupNotifications(items: AppNotification[], now: number, timeZone: string): { id: NotificationGroupId; items: AppNotification[] }[] {
  const today = dayKey(now, timeZone);
  const yesterday = dayKey(now - 86_400_000, timeZone);
  const buckets: Record<NotificationGroupId, AppNotification[]> = { upcoming: [], today: [], yesterday: [], earlier: [] };
  for (const item of items) {
    const at = new Date(item.at).getTime();
    if (Number.isNaN(at)) {
      buckets.earlier.push(item);
      continue;
    }
    const key = dayKey(at, timeZone);
    if (key > today) buckets.upcoming.push(item);
    else if (key === today) buckets.today.push(item);
    else if (key === yesterday) buckets.yesterday.push(item);
    else buckets.earlier.push(item);
  }
  return (Object.keys(buckets) as NotificationGroupId[]).filter((id) => buckets[id].length > 0).map((id) => ({ id, items: buckets[id] }));
}

export function relativeTime(value: string, now: number): string {
  const diff = new Date(value).getTime() - now;
  if (Number.isNaN(diff)) return "";
  const minutes = Math.round(Math.abs(diff) / 60000);
  const future = diff > 0;
  if (minutes < 1) return "just now";
  const text = minutes < 60 ? `${minutes}m` : minutes < 60 * 24 ? `${Math.round(minutes / 60)}h` : `${Math.round(minutes / 1440)}d`;
  return future ? `in ${text}` : `${text} ago`;
}
