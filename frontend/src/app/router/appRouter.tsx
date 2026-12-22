import { Navigate, createBrowserRouter } from "react-router-dom";
import { AutomationPage } from "@/features/automation/AutomationPage";
import { UsagePage } from "@/features/usage/UsagePage";
import { AppLayout } from "@/app/layout/AppLayout";
import { AuthenticatedLayout } from "@/app/layout/AuthenticatedLayout";
import { RequireAuth, RequireGuest } from "@/app/router/routeGuards";
import { SignInPage } from "@/features/auth/SignInPage";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { HealthPage } from "@/features/health/HealthPage";
import { HelpPage } from "@/features/help/HelpPage";
import { DesktopPairPage } from "@/features/desktop/DesktopPairPage";
import { HomePage } from "@/features/home/HomePage";
import { JobApplicationPage } from "@/features/jobApplication/JobApplicationPage";
import { JobApplicationPipelineEntryPage } from "@/features/jobApplication/JobApplicationPipelineEntryPage";
import { JobApplicationProfilePage } from "@/features/jobApplication/JobApplicationProfilePage";
import { LogsPage } from "@/features/logs/LogsPage";
import { MailCheckPage } from "@/features/mailCheck/MailCheckPage";
import { SettingsPage } from "@/features/settings/SettingsPage";
import { StatisticsPage } from "@/features/statistics/StatisticsPage";
import { appPaths } from "@/shared/config/paths";
import { AreaGate } from "@/shared/auth/AreaGate";

export const appRouter = createBrowserRouter([
  {
    path: appPaths.home,
    element: <AppLayout />,
    children: [
      {
        element: <RequireGuest />,
        children: [
          {
            index: true,
            element: <HomePage />,
          },
          {
            path: "sign-in",
            element: <SignInPage />,
          },
        ],
      },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AuthenticatedLayout />,
            children: [
              {
                path: "dashboard",
                element: <DashboardPage />,
              },
              {
                path: "job-application",
                element: (
                  <AreaGate area="JobApplication">
                    <JobApplicationPage />
                  </AreaGate>
                ),
              },
              {
                path: "job-application/pipeline/:entryId",
                element: (
                  <AreaGate area="JobApplication">
                    <JobApplicationPipelineEntryPage />
                  </AreaGate>
                ),
              },
              {
                path: "job-application/profiles/:entryId",
                element: (
                  <AreaGate area="JobApplication">
                    <JobApplicationProfilePage />
                  </AreaGate>
                ),
              },
              {
                path: "statistics",
                element: (
                  <AreaGate area="Statistics">
                    <StatisticsPage />
                  </AreaGate>
                ),
              },
              {
                path: "mail-check",
                element: (
                  <AreaGate area="MailCheck">
                    <MailCheckPage />
                  </AreaGate>
                ),
              },
              {
                path: "automation",
                element: (
                  <AreaGate area="Automation">
                    <AutomationPage />
                  </AreaGate>
                ),
              },
              {
                path: "usage",
                element: (
                  <AreaGate area="Usage">
                    <UsagePage />
                  </AreaGate>
                ),
              },
              {
                path: "logs",
                element: (
                  <AreaGate area="Logs">
                    <LogsPage />
                  </AreaGate>
                ),
              },
              {
                path: "settings",
                element: <SettingsPage />,
              },
              {
                path: "devices/pair",
                element: <DesktopPairPage />,
              },
              {
                path: "help",
                element: <HelpPage />,
              },
              {
                path: "health",
                element: <HealthPage />,
              },
              {
                path: "users",
                element: <Navigate to={appPaths.settings} replace />,
              },
            ],
          },
        ],
      },
    ],
  },
]);
