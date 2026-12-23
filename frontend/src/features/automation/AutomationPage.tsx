import { useSearchParams } from "react-router-dom";
import { BusyDot } from "@/features/automation/automationUi";
import { MailCheckAutomationCard } from "@/features/automation/MailCheckAutomationCard";
import { PipelineAutomationCard } from "@/features/automation/PipelineAutomationCard";
import { JobFetchWorkspace, useJobFetchOverview } from "@/features/automation/fetch/JobFetchWorkspace";
import { StatusUnlockCard } from "@/features/automation/StatusUnlockCard";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { PageContainer, PageHeader, PageTabs, TabPanels, type PageTab } from "@/ui/page";
import { NoTabsAvailable, TabViewOnlyNote, useTabAccess } from "@/shared/auth/tabAccess";

const automationTabs = ["sources", "pipelines", "mail", "unlock"] as const;
type AutomationTab = (typeof automationTabs)[number];

function parseTab(raw: string | null): AutomationTab {
  return automationTabs.find((tab) => tab === raw) ?? "sources";
}

/** Every scheduled trigger in one place: source fetches, pipeline update + generate, and Mail Check. */
export function AutomationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const access = useTabAccess("Automation", automationTabs);
  // A tab the member may not open (ADR 066) falls back to the first allowed one.
  const tab = access.resolve(parseTab(searchParams.get("tab"))) ?? "sources";
  const fetchOverview = useJobFetchOverview();
  const fetching = Boolean(fetchOverview.data?.feeds.some((feed) => feed.running));
  const pipelines = useAutomationRun();

  const allTabs: PageTab<AutomationTab>[] = [
    { value: "sources", label: "Sources", icon: fetching ? <BusyDot title="Fetching jobs" /> : undefined },
    { value: "pipelines", label: "Pipelines", icon: pipelines.running !== null ? <BusyDot title="Pipeline run in progress" /> : undefined },
    { value: "mail", label: "Mail Check" },
    { value: "unlock", label: "Status unlock" },
  ];
  const tabs = allTabs.filter((item) => access.canView(item.value));
  const label = allTabs.find((item) => item.value === tab)?.label ?? "";

  if (access.allowed.length === 0) {
    return <NoTabsAvailable area="Automation" />;
  }

  return (
    <PageContainer>
      <PageHeader
        title="Automation"
        description="Everything Flexis does on its own: job fetch feeds, pipeline runs and Mail Check. It all runs on the server, so it keeps going when this page or your browser is closed."
      />

      <PageTabs
        aria-label="Automation sections"
        tabs={tabs}
        value={tab}
        onChange={(value) =>
          setSearchParams(
            (current) => {
              const next = new URLSearchParams(current);
              next.set("tab", value);
              return next;
            },
            { replace: true },
          )
        }
      />

      <TabViewOnlyNote area="Automation" tab={tab} label={label} />
      <TabPanels value={tab}>
        {tab === "sources" ? <JobFetchWorkspace /> : null}
        {tab === "pipelines" ? <PipelineAutomationCard /> : null}
        {tab === "mail" ? <MailCheckAutomationCard /> : null}
        {tab === "unlock" ? <StatusUnlockCard /> : null}
      </TabPanels>
    </PageContainer>
  );
}
