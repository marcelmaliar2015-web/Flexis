import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Typography from "@mui/material/Typography";
import { alpha, keyframes, useTheme } from "@mui/material/styles";
import {
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  KeyRound,
  Mail,
  MonitorSmartphone,
  ShieldCheck,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { AssistantSettings } from "@/features/assistant";
import { CalendarSettingsTab } from "@/features/calendar/settings/CalendarSettingsTab";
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
import type { PermissionArea } from "@/shared/types/groups";
import { PageContainer, PageHeader, PageTabs } from "@/ui/page";
import { cssTransition, reducedMotionQuery } from "@/ui/motion";

export type SettingsTabId =
  | "account"
  | "calendar"
  | "api-keys"
  | "assistant"
  | "job-application"
  | "mail-check"
  | "devices"
  | "group"
  | "members"
  | "administration";

const settingsTabIds: SettingsTabId[] = [
  "account",
  "devices",
  "calendar",
  "group",
  "members",
  "api-keys",
  "assistant",
  "job-application",
  "mail-check",
  "administration",
];

/** Which Settings tabs the user may open in the active group (ADR 061). */
function tabAllowed(tab: SettingsTabId, permissions: PermissionsView, hasGroup: boolean): boolean {
  switch (tab) {
    case "account":
    case "devices":
      return true;
    case "api-keys":
    case "assistant":
      return hasGroup && permissions.canView("Integrations");
    case "job-application":
    case "calendar":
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

type SectionMeta = {
  label: string;
  icon: LucideIcon;
  scope: "personal" | "group" | "platform";
  description: (groupName: string) => string;
};

const sections: Record<SettingsTabId, SectionMeta> = {
  account: {
    label: "Account",
    icon: UserRound,
    scope: "personal",
    description: () => "Your name, time zone and password.",
  },
  devices: {
    label: "Devices",
    icon: MonitorSmartphone,
    scope: "personal",
    description: () => "Flexis Desktop devices that get your alerts.",
  },
  calendar: {
    label: "Calendar",
    icon: CalendarDays,
    scope: "personal",
    description: () => "How your interview calendar looks: views, hours, theme and what it shows. Only for you.",
  },
  group: {
    label: "Group",
    icon: Building2,
    scope: "group",
    description: (group) => `${group}'s name and time zone, and the Google and Microsoft clients people connect with.`,
  },
  members: {
    label: "Members",
    icon: Users,
    scope: "group",
    description: (group) => `People in ${group}, their roles and what each area lets them do.`,
  },
  "api-keys": {
    label: "API keys",
    icon: KeyRound,
    scope: "group",
    description: (group) => `AI provider keys ${group} uses for pipelines, Mail Check and the assistant.`,
  },
  assistant: {
    label: "AI assistant",
    icon: Sparkles,
    scope: "group",
    description: () => "Ask AI in the floating assistant: key, model, answer style and limits.",
  },
  "job-application": {
    label: "Job Application",
    icon: BriefcaseBusiness,
    scope: "group",
    description: () => "Google connection, sheets and how applications are tracked.",
  },
  "mail-check": {
    label: "Mail Check",
    icon: Mail,
    scope: "group",
    description: () => "Mailboxes, labels and how incoming mail is checked.",
  },
  administration: {
    label: "Administration",
    icon: ShieldCheck,
    scope: "platform",
    description: () => "Every group and user in Flexis. Only Super Admins see this.",
  },
};

/** View-only notice for the area behind a section (null when the user can edit it). */
const sectionArea: Partial<Record<SettingsTabId, PermissionArea>> = {
  "api-keys": "Integrations",
  "job-application": "JobApplication",
  "mail-check": "MailCheck",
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

const panelEnter = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: none; }
`;

const initialVisited: Record<SettingsTabId, boolean> = {
  account: true,
  calendar: false,
  "api-keys": false,
  assistant: false,
  "job-application": false,
  "mail-check": false,
  devices: false,
  group: false,
  members: false,
  administration: false,
};

export function SettingsPage() {
  const auth = useAuth();
  const permissions = usePermissions();
  const hasGroup = Boolean(auth.session?.activeGroup);
  const groupName = auth.session?.activeGroup?.name ?? "your group";
  const allowed = useMemo(
    () => (tab: SettingsTabId) => tabAllowed(tab, permissions, hasGroup),
    [permissions, hasGroup],
  );
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = useMemo(() => parseSettingsTab(searchParams.get("tab"), allowed), [searchParams, allowed]);
  const [tab, setTab] = useState<SettingsTabId>(tabFromUrl);
  const [visited, setVisited] = useState<Record<SettingsTabId, boolean>>(initialVisited);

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

  const visibleTabs = settingsTabIds.filter(allowed);
  const navGroups: { id: SectionMeta["scope"]; label: string; items: SettingsTabId[] }[] = [
    { id: "personal", label: "Personal", items: visibleTabs.filter((id) => sections[id].scope === "personal") },
    { id: "group", label: hasGroup ? groupName : "Group", items: visibleTabs.filter((id) => sections[id].scope === "group") },
    { id: "platform", label: "Platform", items: visibleTabs.filter((id) => sections[id].scope === "platform") },
  ];

  const description = (
    <>
      Your account and Flexis Desktop devices, then the settings of {groupName} you have access to
      {permissions.isGroupAdmin ? ", including its members" : ""}.
      {permissions.isSuperAdmin && !permissions.isImpersonating ? " Administration manages every group and user." : ""}
    </>
  );

  function panel(id: SettingsTabId, content: ReactNode) {
    if (!allowed(id) || (tab !== id && !visited[id])) {
      return null;
    }
    const meta = sections[id];
    const area = sectionArea[id];
    return (
      <SettingsPanel key={id} id={id} active={tab === id} title={meta.label} description={meta.description(groupName)} scope={meta.scope === "group" ? groupName : undefined}>
        {area && !permissions.canEdit(area) ? <ViewOnlyNotice area={area} /> : null}
        {content}
      </SettingsPanel>
    );
  }

  return (
    <PageContainer>
      <PageHeader title="Settings" description={description} />

      <Box sx={{ display: { xs: "block", lg: "none" } }}>
        <PageTabs
          aria-label="Settings sections"
          value={tab}
          onChange={(value) => selectTab(value)}
          tabs={visibleTabs.map((id) => {
            const Icon = sections[id].icon;
            return { value: id, label: sections[id].label, icon: <Icon size={16} aria-hidden /> };
          })}
        />
      </Box>

      <Box sx={{ display: "grid", gap: { lg: 5 }, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "220px minmax(0, 1fr)" }, alignItems: "start" }}>
        <Box component="nav" aria-label="Settings sections" sx={{ display: { xs: "none", lg: "block" }, position: "sticky", top: 80 }}>
          {navGroups
            .filter((group) => group.items.length > 0)
            .map((group) => (
              <Box key={group.id} sx={{ mb: 2.5 }}>
                <Typography
                  variant="overline"
                  component="div"
                  sx={{ color: "text.secondary", px: 1.5, mb: 0.75, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                >
                  {group.label}
                </Typography>
                <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "grid", gap: "2px" }}>
                  {group.items.map((id) => (
                    <li key={id}>
                      <SettingsNavItem icon={sections[id].icon} label={sections[id].label} active={tab === id} onClick={() => selectTab(id)} />
                    </li>
                  ))}
                </Box>
              </Box>
            ))}
        </Box>

        <Box sx={{ minWidth: 0, maxWidth: 1040 }}>
          {panel("account", <AccountProfile />)}
          {panel("devices", <DesktopDevicesSettings />)}
          {panel("calendar", <CalendarSettingsTab />)}
          {panel("group", <GroupSettingsTab />)}
          {panel("members", <MembersSettings />)}
          {panel("api-keys", <ApiKeysSettingsTab />)}
          {panel("assistant", <AssistantSettings />)}
          {panel("job-application", <JobApplicationSettingsTab />)}
          {panel("mail-check", <MailCheckSettingsTab />)}
          {panel("administration", <AdministrationSettings />)}
        </Box>
      </Box>
    </PageContainer>
  );
}

function SettingsNavItem({ icon: Icon, label, active, onClick }: { icon: LucideIcon; label: string; active: boolean; onClick: () => void }) {
  const theme = useTheme();
  return (
    <ButtonBase
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      sx={{
        position: "relative",
        width: "100%",
        height: 36,
        px: 1.5,
        gap: 1.25,
        justifyContent: "flex-start",
        borderRadius: "8px",
        fontSize: 14,
        fontWeight: active ? 600 : 500,
        color: active ? "primary.main" : "text.secondary",
        bgcolor: active ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.14 : 0.1) : "transparent",
        transition: cssTransition("instant", "background-color", "color"),
        "&:hover": { bgcolor: active ? undefined : theme.palette.surface.subtle, color: active ? undefined : "text.primary" },
        "&.Mui-focusVisible": { outline: `2px solid ${theme.palette.surface.focusRing}`, outlineOffset: 1 },
        "&::before": {
          content: '""',
          position: "absolute",
          left: 0,
          top: 8,
          bottom: 8,
          width: 3,
          borderRadius: 3,
          bgcolor: "primary.main",
          transform: active ? "scaleY(1)" : "scaleY(0)",
          transition: cssTransition("base", "transform"),
        },
      }}
    >
      <Icon size={18} strokeWidth={active ? 2.2 : 1.9} aria-hidden style={{ flexShrink: 0 }} />
      <Box component="span" sx={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {label}
      </Box>
    </ButtonBase>
  );
}

function SettingsPanel({
  id,
  active,
  title,
  description,
  scope,
  children,
}: {
  id: SettingsTabId;
  active: boolean;
  title: string;
  description: string;
  scope?: string;
  children: ReactNode;
}) {
  return (
    <Box
      role="tabpanel"
      id={`settings-panel-${id}`}
      aria-label={title}
      hidden={!active}
      sx={{ animation: `${panelEnter} 200ms cubic-bezier(.2,.8,.2,1)`, [reducedMotionQuery]: { animation: "none" } }}
    >
      <Box sx={{ mb: 2.5 }}>
        {scope ? (
          <Typography variant="overline" component="div" sx={{ color: "text.secondary" }}>
            {scope}
          </Typography>
        ) : null}
        <Typography component="h2" sx={{ m: 0, fontSize: 20, lineHeight: "28px", fontWeight: 700, letterSpacing: "-0.1px" }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.25 }}>
          {description}
        </Typography>
      </Box>
      {children}
    </Box>
  );
}

/** ViewOnlyStrip restyled as a rounded notice inside the content column. */
function ViewOnlyNotice({ area }: { area: PermissionArea }) {
  return (
    <Box sx={{ mb: 2, "& [data-testid=view-only]": { borderRadius: "12px", border: 1, borderColor: "divider", px: 2, py: 0.5 } }}>
      <ViewOnlyStrip area={area} />
    </Box>
  );
}
