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
                element: <JobApplicationPage />,
              },
              {
                path: "job-application/pipeline/:entryId",
                element: <JobApplicationPipelineEntryPage />,
              },
              {
                path: "job-application/profiles/:entryId",
                element: <JobApplicationProfilePage />,
              },
              {
                path: "statistics",
                element: <StatisticsPage />,
              },
              {
                path: "mail-check",
                element: <MailCheckPage />,
              },
              {
                path: "automation",
                element: <AutomationPage />,
              },
              {
                path: "usage",
                element: <UsagePage />,
              },
              {
                path: "logs",
                element: <LogsPage />,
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
