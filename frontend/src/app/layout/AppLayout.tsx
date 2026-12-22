import { Outlet } from "react-router-dom";
import { MailCheckProvider } from "@/app/providers/MailCheckProvider";

/**
 * Root route element. Public pages (landing, sign-in) render full-page; the signed-in app frame lives in
 * AuthenticatedLayout. Mail Check auto-check state is shared by both (it only runs for signed-in users).
 */
export function AppLayout() {
  return (
    <MailCheckProvider>
      <Outlet />
    </MailCheckProvider>
  );
}
