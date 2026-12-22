import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { BusyDot } from "@/features/automation/automationUi";
import { MailCheckAutomationCard } from "@/features/automation/MailCheckAutomationCard";
import { PipelineAutomationCard } from "@/features/automation/PipelineAutomationCard";
import { SourceAutomationCard } from "@/features/automation/SourceAutomationCard";
import { StatusUnlockCard } from "@/features/automation/StatusUnlockCard";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { getJobright, jobrightQueryKey } from "@/shared/api/jobright";
import { PageContainer, PageHeader, PageTabs, TabPanels, type PageTab } from "@/ui/page";

const automationTabs = ["sources", "pipelines", "mail", "unlock"] as const;
type AutomationTab = (typeof automationTabs)[number];

function parseTab(raw: string | null): AutomationTab {
  return automationTabs.find((tab) => tab === raw) ?? "sources";
}

/** Every scheduled trigger in one place: source fetches, pipeline update + generate, and Mail Check. */
export function AutomationPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = parseTab(searchParams.get("tab"));
  const jobright = useQuery({
    queryKey: jobrightQueryKey,
    queryFn: getJobright,
    refetchInterval: (query) => (query.state.data?.running ? 2_000 : 60_000),
  });
  const pipelines = useAutomationRun();

  const tabs: PageTab<AutomationTab>[] = [
    { value: "sources", label: "Sources", icon: jobright.data?.running ? <BusyDot title="Fetching jobs" /> : undefined },
    { value: "pipelines", label: "Pipelines", icon: pipelines.running !== null ? <BusyDot title="Pipeline run in progress" /> : undefined },
    { value: "mail", label: "Mail Check" },
    { value: "unlock", label: "Status unlock" },
  ];

  return (
    <PageContainer>
      <PageHeader
        title="Automation"
        description="Everything Flexis does on its own: source fetches, pipeline runs and Mail Check. It all runs on the server, so it keeps going when this page or your browser is closed."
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

      <TabPanels value={tab}>
        {tab === "sources" ? <SourceAutomationCard /> : null}
        {tab === "pipelines" ? <PipelineAutomationCard /> : null}
        {tab === "mail" ? <MailCheckAutomationCard /> : null}
        {tab === "unlock" ? <StatusUnlockCard /> : null}
      </TabPanels>
    </PageContainer>
  );
}
