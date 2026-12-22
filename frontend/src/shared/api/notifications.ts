import { getJson, postJson, putJson } from "@/shared/api/client";

export type NotificationSeverity = "critical" | "warning" | "info" | "success";

export interface AppNotification {
  key: string;
  /** Changes when the notification's content changes; a new fingerprint shows it as unread again. */
  fingerprint: string;
  category: string;
  severity: NotificationSeverity;
  title: string;
  detail: string;
  at: string;
  link: string;
  action: string;
  read: boolean;
}

export interface NotificationCategory {
  id: string;
  label: string;
  description: string;
  muted: boolean;
}

export interface NotificationBoard {
  items: AppNotification[];
  unread: number;
  categories: NotificationCategory[];
  /** Labels of sources that could not be checked this time. */
  unavailable: string[];
  checkedAt: string;
}

export interface NotificationRef {
  key: string;
  fingerprint: string;
}

export const notificationsQueryKey = ["notifications"] as const;

export function getNotifications(): Promise<NotificationBoard> {
  return getJson<NotificationBoard>("/api/notifications");
}

/** null = every notification currently shown. */
export function markNotificationsRead(items: NotificationRef[] | null): Promise<void> {
  return postJson<void>("/api/notifications/read", { items });
}

export function dismissNotifications(items: NotificationRef[] | null): Promise<void> {
  return postJson<void>("/api/notifications/dismiss", { items });
}

export function setNotificationPreferences(muted: string[]): Promise<NotificationBoard> {
  return putJson<NotificationBoard>("/api/notifications/preferences", { muted });
}
