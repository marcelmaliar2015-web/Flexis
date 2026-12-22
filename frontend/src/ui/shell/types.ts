import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type ShellNavItem = {
  /** Stable id (used for the shared-layout highlight). */
  id: string;
  label: string;
  /** Route path; also used for active matching (exact or prefix + "/"). */
  path: string;
  icon: LucideIcon;
  /** Extra active matcher (e.g. "/devices" also activates Settings). */
  match?: (pathname: string) => boolean;
  /** Work in progress for this area: shows a soft pulsing dot. */
  busy?: boolean;
  busyTitle?: string;
  /** Compact count pill (e.g. Need action). Hidden when 0/undefined. */
  count?: number;
  countTone?: "primary" | "warning" | "neutral";
  /** View-only access (ADR 061): lock icon + tooltip. Hidden areas must be left out by the caller. */
  viewOnly?: boolean;
};

export type ShellNavSection = {
  id: string;
  /** Overline, e.g. "Workspace". Omit for an untitled group. */
  label?: string;
  items: ShellNavItem[];
};

export type ShellUser = {
  name: string;
  email?: string;
  /** Short role text shown under the name (e.g. "Admin · Acme"). */
  roleLabel?: string;
  initials?: string;
  avatarUrl?: string;
};

export type ShellGroup = {
  id: string;
  name: string;
  role?: string | null;
  /** Secondary text in the menu instead of the role chip (e.g. "4 members"). */
  detail?: string | null;
};

export type ShellImpersonation = {
  personName: string;
  groupName?: string | null;
  /** Optional, e.g. "Ends 14:30". */
  detail?: string;
};

export type ShellBreadcrumb = {
  label: string;
  path?: string;
};

export type ShellMenuAction = {
  id: string;
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "danger";
  dividerBefore?: boolean;
};

export type ShellSlot = ReactNode;
