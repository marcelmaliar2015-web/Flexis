import { Suspense } from "react";
import { lazyPage } from "@/shared/lazyPage";
import { Navigate, createBrowserRouter, useLocation } from "react-router-dom";
import { AppLayout } from "@/app/layout/AppLayout";
import { AuthenticatedLayout } from "@/app/layout/AuthenticatedLayout";
import { RequireAuth, RequireGuest } from "@/app/router/routeGuards";
import { NotFoundPage, RouteErrorPage } from "@/app/router/RouteFallbacks";
import { SignInPage } from "@/app/router/SignInRoute";
import { appPaths } from "@/shared/config/paths";
import { AreaGate } from "@/shared/auth/AreaGate";

// Pages load on demand so the landing and sign-in screens stay light; the shell shows a skeleton meanwhile.
const AutomationPage = lazyPage(() => import("@/features/automation/AutomationPage").then((m) => ({ default: m.AutomationPage })));
const UsagePage = lazyPage(() => import("@/features/usage/UsagePage").then((m) => ({ default: m.UsagePage })));
const CalendarPage = lazyPage(() => import("@/features/calendar/CalendarPage").then((m) => ({ default: m.CalendarPage })));
const DashboardPage = lazyPage(() => import("@/features/dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })));
const HealthPage = lazyPage(() => import("@/features/health/HealthPage").then((m) => ({ default: m.HealthPage })));
const HelpPage = lazyPage(() => import("@/features/help/HelpPage").then((m) => ({ default: m.HelpPage })));
const DesktopPairPage = lazyPage(() => import("@/features/desktop/DesktopPairPage").then((m) => ({ default: m.DesktopPairPage })));
const JobApplicationPage = lazyPage(() => import("@/features/jobApplication/JobApplicationPage").then((m) => ({ default: m.JobApplicationPage })));
const JobApplicationPipelineEntryPage = lazyPage(() => import("@/features/jobApplication/JobApplicationPipelineEntryPage").then((m) => ({ default: m.JobApplicationPipelineEntryPage })));
const JobApplicationProfilePage = lazyPage(() => import("@/features/jobApplication/JobApplicationProfilePage").then((m) => ({ default: m.JobApplicationProfilePage })));
const LogsPage = lazyPage(() => import("@/features/logs/LogsPage").then((m) => ({ default: m.LogsPage })));
const MailCheckPage = lazyPage(() => import("@/features/mailCheck/MailCheckPage").then((m) => ({ default: m.MailCheckPage })));
const SettingsPage = lazyPage(() => import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const StatisticsPage = lazyPage(() => import("@/features/statistics/StatisticsPage").then((m) => ({ default: m.StatisticsPage })));
const LandingPage = lazyPage(() => import("@/features/landing/LandingPage"));

function LandingRoute() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100dvh", background: "#1e1b4b" }} />}>
      <LandingPage signInPath={appPaths.signIn} helpPath="#help" />
    </Suspense>
  );
}

/** Old sign-in paths (/login, /signin) keep working: same query and state. */
function SignInAlias() {
  const location = useLocation();
  return <Navigate to={{ pathname: appPaths.signIn, search: location.search }} replace state={location.state} />;
}

export const appRouter = createBrowserRouter([
  {
    path: appPaths.home,
    element: <AppLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        element: <RequireGuest />,
        children: [
          {
            index: true,
            element: <LandingRoute />,
          },
          {
            path: "sign-in",
            element: <SignInPage />,
          },
          {
            path: "login",
            element: <SignInAlias />,
          },
          {
            path: "signin",
            element: <SignInAlias />,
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
                path: "calendar",
                element: (
                  <AreaGate area="JobApplication">
                    <CalendarPage />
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
              {
                path: "*",
                element: <NotFoundPage />,
              },
            ],
          },
        ],
      },
    ],
  },
]);
