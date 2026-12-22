import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { queryClient } from "@/app/providers/queryClient";
import { ColorModeProvider } from "@/app/providers/ColorModeProvider";
import { ErrorBoundary } from "@/app/providers/ErrorBoundary";
import { GoogleSyncProvider } from "@/app/providers/GoogleSyncProvider";
import { NotificationProvider } from "@/app/providers/NotificationProvider";
import { SessionLifecycle } from "@/app/providers/SessionLifecycle";
import { AuthProvider } from "@/shared/auth/AuthProvider";
import { IssueLogDrawer } from "@/shared/notifications/IssueLogDrawer";

type AppProvidersProps = {
  children: ReactNode;
};

export function AppProviders({ children }: AppProvidersProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ColorModeProvider>
        <NotificationProvider>
          <ErrorBoundary>
            <AuthProvider>
              <SessionLifecycle />
              <GoogleSyncProvider>{children}</GoogleSyncProvider>
              <IssueLogDrawer />
            </AuthProvider>
          </ErrorBoundary>
        </NotificationProvider>
      </ColorModeProvider>
    </QueryClientProvider>
  );
}
