/**
 * In-app toasts (ADR 062 "Feedback"): stacked bottom-left, max 3 visible, success auto-hides after 4 s,
 * errors stay until dismissed. Rendered by <ToastViewport /> (app/providers/NotificationProvider).
 */
export type ToastTone = "success" | "info" | "warning" | "error";

export type ToastKind =
  | "interviews"
  | "mail"
  | "ai"
  | "jobright"
  | "automation"
  | "resume"
  | "integrations"
  | "sheets"
  | "issue"
  | "generic";

export type ToastAction = {
  label: string;
  onClick: () => void;
};

export type Toast = {
  id: string;
  tone: ToastTone;
  title: string;
  message?: string;
  /** Picks the icon; defaults to the tone icon. */
  kind?: ToastKind;
  action?: ToastAction;
  /** Milliseconds until it hides; null keeps it until dismissed. Defaults by tone. */
  autoHideMs?: number | null;
  onDismiss?: () => void;
};

export const maxVisibleToasts = 3;

const defaultAutoHide: Record<ToastTone, number | null> = {
  success: 4_000,
  info: 6_000,
  warning: 8_000,
  error: null,
};

type Listener = () => void;

let toasts: Toast[] = [];
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((listener) => listener());
}

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Shows a toast; a toast with the same id replaces the earlier one. Returns its id. */
export function pushToast(draft: Omit<Toast, "id"> & { id?: string }): string {
  const id = draft.id ?? makeId();
  const toast: Toast = {
    ...draft,
    id,
    autoHideMs: draft.autoHideMs === undefined ? defaultAutoHide[draft.tone] : draft.autoHideMs,
  };
  const existing = toasts.findIndex((item) => item.id === id);
  toasts = existing >= 0 ? toasts.map((item, index) => (index === existing ? toast : item)) : [...toasts, toast];
  // Never pile up: keep a short queue behind the visible ones.
  if (toasts.length > maxVisibleToasts * 3) {
    toasts = toasts.slice(-maxVisibleToasts * 3);
  }
  emit();
  return id;
}

export function dismissToast(id: string) {
  const toast = toasts.find((item) => item.id === id);
  if (!toast) {
    return;
  }
  toasts = toasts.filter((item) => item.id !== id);
  emit();
  toast.onDismiss?.();
}

export function getToasts(): Toast[] {
  return toasts;
}

export function subscribeToasts(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
