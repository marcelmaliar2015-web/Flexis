import Box from "@mui/material/Box";
import { BriefcaseBusiness, Mail } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { JobApplicationLogsTab } from "@/features/jobApplication/JobApplicationLogsTab";
import { MailCheckLogTab } from "@/features/mailCheck/MailCheckLogTab";
import { PageContainer, PageHeader, PageTabs } from "@/ui/page";
import { reducedMotionQuery } from "@/ui/motion";

export type LogsTabId = "job-application" | "mail-check";

const logsTabIds: LogsTabId[] = ["job-application", "mail-check"];

function parseLogsTab(raw: string | null): LogsTabId {
  if (raw && logsTabIds.includes(raw as LogsTabId)) {
    return raw as LogsTabId;
  }

  return "job-application";
}

export function LogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tabFromUrl = useMemo(() => parseLogsTab(searchParams.get("tab")), [searchParams]);
  const [tab, setTab] = useState<LogsTabId>(tabFromUrl);
  const [visited, setVisited] = useState<Record<LogsTabId, boolean>>({
    "job-application": true,
    "mail-check": false,
  });

  useEffect(() => {
    setTab(tabFromUrl);
    setVisited((current) => ({ ...current, [tabFromUrl]: true }));
  }, [tabFromUrl]);

  function selectTab(next: LogsTabId) {
    setTab(next);
    setVisited((current) => ({ ...current, [next]: true }));
    const params = new URLSearchParams(searchParams);
    params.set("tab", next);
    setSearchParams(params, { replace: true });
  }

  return (
    <PageContainer>
      <PageHeader
        title="Activity"
        description="Job Application and Mail Check activity in one place. Each tab is paged so long histories stay readable."
      />
      <PageTabs
        aria-label="Log sources"
        value={tab}
        onChange={selectTab}
        tabs={[
          { value: "job-application", label: "Job Application", icon: <BriefcaseBusiness size={16} aria-hidden /> },
          { value: "mail-check", label: "Mail Check", icon: <Mail size={16} aria-hidden /> },
        ]}
      />
      <Box role="tabpanel" id="tabpanel-job-application" aria-labelledby="tab-job-application" hidden={tab !== "job-application"} sx={panelSx}>
        <JobApplicationLogsTab />
      </Box>
      {tab === "mail-check" || visited["mail-check"] ? (
        <Box role="tabpanel" id="tabpanel-mail-check" aria-labelledby="tab-mail-check" hidden={tab !== "mail-check"} sx={panelSx}>
          <MailCheckLogTab />
        </Box>
      ) : null}
    </PageContainer>
  );
}

/** Panels stay mounted (paging state survives tab switches); a quick fade when one is shown. */
const panelSx = {
  animation: "logsPanelIn 140ms cubic-bezier(.2,.8,.2,1)",
  "@keyframes logsPanelIn": { from: { opacity: 0 }, to: { opacity: 1 } },
  [reducedMotionQuery]: { animation: "none" },
} as const;
