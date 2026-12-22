import type { ApplicationRow } from "@/shared/api/applications";

/** "45 min", "3 h 10 min", "2 d 4 h"; under a minute → "< 1 min". */
export function durationText(ms: number): string {
  const minutes = Math.round(Math.abs(ms) / 60_000);
  if (minutes < 1) {
    return "< 1 min";
  }
  if (minutes < 60) {
    return `${minutes} min`;
  }
  if (minutes < 24 * 60) {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest > 0 ? `${hours} h ${rest} min` : `${hours} h`;
  }
  const days = Math.floor(minutes / (24 * 60));
  const hours = Math.floor((minutes % (24 * 60)) / 60);
  return hours > 0 ? `${days} d ${hours} h` : `${days} d`;
}

/**
 * Time from the row being added to its Status becoming Applied, in ms. Null when either time is unknown,
 * or when Applied was seen before the Added time (an Added cell edited by hand).
 */
export function addedToApplied(row: ApplicationRow): number | null {
  if (!row.addedAt || !row.markedAppliedAt) {
    return null;
  }
  const ms = new Date(row.markedAppliedAt).getTime() - new Date(row.addedAt).getTime();
  return ms >= 0 ? ms : null;
}
