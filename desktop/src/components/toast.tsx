// In-app toasts (confirmations inside the window, not Windows notifications).
import { Toast, ToastTitle, useToastController, type ToastIntent } from "@fluentui/react-components";
import { useCallback } from "react";

export const TOASTER_ID = "app-toaster";

export function useNotify() {
  const { dispatchToast } = useToastController(TOASTER_ID);
  return useCallback(
    (title: string, intent: ToastIntent = "success") =>
      dispatchToast(
        <Toast>
          <ToastTitle>{title}</ToastTitle>
        </Toast>,
        { intent, timeout: 3500 },
      ),
    [dispatchToast],
  );
}
