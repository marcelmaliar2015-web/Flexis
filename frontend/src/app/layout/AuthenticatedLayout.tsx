import Box from "@mui/material/Box";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemText from "@mui/material/ListItemText";
import { styled } from "@mui/material/styles";
import { useIsMutating } from "@tanstack/react-query";
import { Link as RouterLink, Outlet, useLocation } from "react-router-dom";
import { MailCheckRunProvider, useMailCheckRunState } from "@/app/providers/MailCheckRunProvider";
import { PipelineBulkRunProvider, usePipelineBulkRunState } from "@/app/providers/PipelineBulkRunProvider";
import { useResumeRuns } from "@/features/jobApplication/useResumeRuns";
import { jobPipelineRunMutationKey } from "@/shared/api/pipeline";
import { appPaths } from "@/shared/config/paths";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { BusyLabel } from "@/shared/ui/BusyLabel";
import { DesktopAppPromo } from "@/features/desktop/DesktopAppPromo";

const AuthenticatedRoot = styled(Box)({
  flex: 1,
  display: "flex",
  minHeight: 0,
  overflow: "hidden",
});

const SidePanel = styled("nav")(({ theme }) => ({
  width: 240,
  flexShrink: 0,
  padding: theme.spacing(1),
  borderRight: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
}));

const MainPane = styled("section")({
  flex: 1,
  minWidth: 0,
  minHeight: 0,
  overflow: "auto",
  scrollbarGutter: "stable",
});

const appNavItems = [
  { label: "Dashboard", path: appPaths.dashboard },
  { label: "Job Application", path: appPaths.jobApplication },
  { label: "Statistics", path: appPaths.statistics },
  { label: "Mail Check", path: appPaths.mailCheck },
  { label: "Automation", path: appPaths.automation },
  { label: "Usage", path: appPaths.usage },
  { label: "Logs", path: appPaths.logs },
  { label: "Settings", path: appPaths.settings },
  { label: "Help", path: appPaths.help },
] as const;

function isAppNavActive(pathname: string, path: string) {
  return pathname === path || pathname.startsWith(`${path}/`);
}

type AppNavPath = (typeof appNavItems)[number]["path"];

type NavActivity = {
  busy: boolean;
  busyTitle: string;
};

function useNavActivity(): Partial<Record<AppNavPath, NavActivity>> {
  const bulkRun = usePipelineBulkRunState();
  const mailCheckRun = useMailCheckRunState();
  const pipelineRowRuns = useIsMutating({ mutationKey: jobPipelineRunMutationKey });
  const resumeRuns = useResumeRuns();
  const automation = useAutomationRun();
  const pipelineBusy = bulkRun.running || pipelineRowRuns > 0 || automation.running !== null;

  return {
    [appPaths.jobApplication]: {
      busy: pipelineBusy || resumeRuns.running,
      busyTitle: pipelineBusy ? "Pipeline run in progress" : "Resume generation in progress",
    },
    [appPaths.mailCheck]: {
      busy: mailCheckRun.checking,
      busyTitle: "Manual check in progress",
    },
    [appPaths.automation]: {
      busy: automation.running !== null,
      busyTitle:
        automation.running?.trigger === "schedule" ? "Scheduled pipeline run in progress" : "Pipeline run in progress",
    },
  };
}

export function AuthenticatedLayout() {
  return (
    <PipelineBulkRunProvider>
      <MailCheckRunProvider>
        <AuthenticatedShell />
      </MailCheckRunProvider>
    </PipelineBulkRunProvider>
  );
}

function AuthenticatedShell() {
  const location = useLocation();
  const navActivity = useNavActivity();

  return (
    <AuthenticatedRoot>
      <SidePanel>
        <List>
          {appNavItems.map((item) => (
            <ListItem key={item.path} disablePadding>
              <ListItemButton
                component={RouterLink}
                to={item.path}
                selected={isAppNavActive(location.pathname, item.path)}
              >
                <ListItemText
                  primary={
                    <BusyLabel
                      label={item.label}
                      busy={navActivity[item.path]?.busy ?? false}
                      busyTitle={navActivity[item.path]?.busyTitle ?? ""}
                    />
                  }
                />
              </ListItemButton>
            </ListItem>
          ))}
        </List>
        <Box sx={{ mt: "auto", pt: 2, pb: 0.5 }}>
          <DesktopAppPromo />
        </Box>
      </SidePanel>
      <MainPane>
        <Outlet />
      </MainPane>
    </AuthenticatedRoot>
  );
}
