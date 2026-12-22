import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { JobApplicationSettingsTab } from "@/features/jobApplication/JobApplicationSettingsTab";
import { MailCheckSettingsTab } from "@/features/mailCheck/MailCheckSettingsTab";
import { ApiKeysSettingsTab } from "@/features/aiKeys/ApiKeysSettingsTab";
import { AccountProfile } from "@/features/settings/AccountProfile";
import { DesktopDevicesSettings } from "@/features/desktop/DesktopDevicesSettings";
import { AdministrationSettings } from "@/features/settings/AdministrationSettings";
import { GroupSettingsTab } from "@/features/settings/GroupSettingsTab";
import { MembersSettings } from "@/features/settings/MembersSettings";
import { useAuth, usePermissions, type PermissionsView } from "@/shared/auth/AuthProvider";
import { ViewOnlyStrip } from "@/shared/auth/AreaGate";

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

export type SettingsTabId =
  | "account"
  | "api-keys"
  | "job-application"
  | "mail-check"
  | "devices"
  | "group"
  | "members"
  | "administration";

const settingsTabIds: SettingsTabId[] = [
  "account",
  "api-keys",
  "job-application",
  "mail-check",
  "devices",
  "group",
  "members",
  "administration",
];

/** Which Settings tabs the user may open in the active group (ADR 061). */
function tabAllowed(tab: SettingsTabId, permissions: PermissionsView, hasGroup: boolean): boolean {
  switch (tab) {
    case "account":
    case "devices":
      return true;
    case "api-keys":
      return hasGroup && permissions.canView("Integrations");
    case "job-application":
      return hasGroup && permissions.canView("JobApplication");
    case "mail-check":
      return hasGroup && permissions.canView("MailCheck");
    case "group":
      return hasGroup && permissions.canView("Integrations");
    case "members":
      return hasGroup && permissions.isGroupAdmin;
    case "administration":
      return permissions.isSuperAdmin && !permissions.isImpersonating;
  }
}

const settingsTabLabels: Record<SettingsTabId, string> = {
  account: "Account",
  "api-keys": "API keys",
  "job-application": "Job Application",
  "mail-check": "Mail Check",
  devices: "Devices",
  group: "Group",
  members: "Members",
  administration: "Administration",
};

function parseSettingsTab(raw: string | null, allowed: (tab: SettingsTabId) => boolean): SettingsTabId {
  if (raw === "admin") {
    return allowed("group") ? "group" : "account";
  }
  if (raw && settingsTabIds.includes(raw as SettingsTabId) && allowed(raw as SettingsTabId)) {
    return raw as SettingsTabId;
  }

  return "account";
}

export function SettingsPage() {
  const auth = useAuth();
  const permissions = usePermissions();
  const hasGroup = Boolean(auth.session?.activeGroup);
  const allowed = useMemo(
    () => (tab: SettingsTabId) => tabAllowed(tab, permissions, hasGroup),
    [permissions, hasGroup],
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = useMemo(() => parseSettingsTab(searchParams.get("tab"), allowed), [searchParams, allowed]);
  const [tab, setTab] = useState<SettingsTabId>(tabFromUrl);
  const [visited, setVisited] = useState<Record<SettingsTabId, boolean>>({
    account: true,
    "api-keys": false,
    "job-application": false,
    "mail-check": false,
    devices: false,
    group: false,
    members: false,
    administration: false,
  });

  useEffect(() => {
    setTab(tabFromUrl);
    setVisited((current) => ({ ...current, [tabFromUrl]: true }));
  }, [tabFromUrl]);

  useEffect(() => {
    if (searchParams.get("google") && allowed("job-application")) {
      setTab("job-application");
      setVisited((current) => ({ ...current, "job-application": true }));
      return;
    }

    if (searchParams.get("mailbox") && allowed("mail-check")) {
      setTab("mail-check");
      setVisited((current) => ({ ...current, "mail-check": true }));
    }
  }, [searchParams, allowed]);

  function selectTab(next: SettingsTabId) {
    setTab(next);
    setVisited((current) => ({ ...current, [next]: true }));
    const params = new URLSearchParams(searchParams);
    if (next === "account") {
      params.delete("tab");
    } else {
      params.set("tab", next);
    }
    setSearchParams(params, { replace: true });
  }

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack spacing={1}>
            <Typography variant="overline" color="secondary">
              Account
            </Typography>
            <Typography variant="h4" component="h1">
              Settings
            </Typography>
            <AccentRule />
            <Typography variant="body2" color="text.secondary">
              Your account and Flexis Desktop devices, then the settings of{" "}
              {auth.session?.activeGroup?.name ?? "your group"} you have access to
              {permissions.isGroupAdmin ? ", including its members" : ""}.
              {permissions.isSuperAdmin && !permissions.isImpersonating
                ? " Administration manages every group and user."
                : ""}
            </Typography>
          </Stack>

          <Tabs
            value={tab}
            onChange={(_event, value: SettingsTabId) => {
              selectTab(value);
            }}
            variant="scrollable"
            allowScrollButtonsMobile
          >
            {settingsTabIds.filter(allowed).map((id) => (
              <Tab key={id} label={settingsTabLabels[id]} value={id} />
            ))}
          </Tabs>

          <Box role="tabpanel" hidden={tab !== "account"}>
            <AccountProfile />
          </Box>
          {allowed("api-keys") && (tab === "api-keys" || visited["api-keys"]) ? (
            <Box role="tabpanel" hidden={tab !== "api-keys"}>
              {permissions.canEdit("Integrations") ? null : <ViewOnlyStrip area="Integrations" />}
              <ApiKeysSettingsTab />
            </Box>
          ) : null}
          {allowed("job-application") && (tab === "job-application" || visited["job-application"]) ? (
            <Box role="tabpanel" hidden={tab !== "job-application"}>
              {permissions.canEdit("JobApplication") ? null : <ViewOnlyStrip area="JobApplication" />}
              <JobApplicationSettingsTab />
            </Box>
          ) : null}
          {allowed("mail-check") && (tab === "mail-check" || visited["mail-check"]) ? (
            <Box role="tabpanel" hidden={tab !== "mail-check"}>
              {permissions.canEdit("MailCheck") ? null : <ViewOnlyStrip area="MailCheck" />}
              <MailCheckSettingsTab />
            </Box>
          ) : null}
          {tab === "devices" || visited.devices ? (
            <Box role="tabpanel" hidden={tab !== "devices"}>
              <DesktopDevicesSettings />
            </Box>
          ) : null}
          {allowed("group") && (tab === "group" || visited.group) ? (
            <Box role="tabpanel" hidden={tab !== "group"}>
              <GroupSettingsTab />
            </Box>
          ) : null}
          {allowed("members") && (tab === "members" || visited.members) ? (
            <Box role="tabpanel" hidden={tab !== "members"}>
              <MembersSettings />
            </Box>
          ) : null}
          {allowed("administration") && (tab === "administration" || visited.administration) ? (
            <Box role="tabpanel" hidden={tab !== "administration"}>
              <AdministrationSettings />
            </Box>
          ) : null}
        </Stack>
      </Container>
    </Box>
  );
}
