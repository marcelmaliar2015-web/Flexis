import { useEffect, type ReactNode } from "react";
import { isApiError } from "@/shared/api/errors";
import { reportIssue, restoreIssueToast } from "@/shared/notifications/issueStore";
import { ToastViewport } from "@/shared/notifications/ToastViewport";

type NotificationProviderProps = {
  children: ReactNode;
};

export function NotificationProvider({ children }: NotificationProviderProps) {
  // Bring back an issue toast that was still showing before a reload.
  useEffect(() => {
    restoreIssueToast();
  }, []);

  useEffect(() => {
    function onWindowError(event: ErrorEvent) {
      const message = event.error instanceof Error ? event.error.message : event.message;
      if (!message || message.includes("ResizeObserver")) {
        return;
      }
      reportIssue({
        severity: "error",
        source: "window",
        message,
        detail: event.error instanceof Error ? event.error.stack : undefined,
      });
    }

    function onUnhandled(event: PromiseRejectionEvent) {
      const reason = event.reason;
      if (isApiError(reason)) {
        return;
      }
      const message = reason instanceof Error ? reason.message : String(reason ?? "Unhandled promise rejection.");
      if (message.includes("ResizeObserver") || message.startsWith("Could not reach the API.")) {
        return;
      }
      reportIssue({
        severity: "error",
        source: "window",
        message,
        detail: reason instanceof Error ? reason.stack : undefined,
      });
    }

    window.addEventListener("error", onWindowError);
    window.addEventListener("unhandledrejection", onUnhandled);
    return () => {
      window.removeEventListener("error", onWindowError);
      window.removeEventListener("unhandledrejection", onUnhandled);
    };
  }, []);

  return (
    <>
      {children}
      <ToastViewport />
    </>
  );
}
