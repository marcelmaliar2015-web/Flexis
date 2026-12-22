import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { MailCheckAutomationCard } from "@/features/automation/MailCheckAutomationCard";
import { PipelineAutomationCard } from "@/features/automation/PipelineAutomationCard";
import { SourceAutomationCard } from "@/features/automation/SourceAutomationCard";
import { StatusUnlockCard } from "@/features/automation/StatusUnlockCard";
import { useAutomationRun } from "@/features/automation/useAutomationRun";
import { getJobright, jobrightQueryKey } from "@/shared/api/jobright";
import { BusyLabel } from "@/shared/ui/BusyLabel";

const AccentRule = styled("span")(({ theme }) => ({
  display: "block",
  width: 40,
  height: 2,
  marginTop: theme.spacing(1.5),
  backgroundColor: theme.palette.secondary.main,
}));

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

  return (
    <Box sx={{ py: { xs: 4, md: 6 } }}>
      <Container maxWidth="xl">
        <Stack spacing={3}>
          <Stack spacing={1}>
            <Typography variant="overline" color="secondary">
              Automation
            </Typography>
            <Typography variant="h4" component="h1">
              Triggers and schedules
            </Typography>
            <AccentRule />
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 900 }}>
              Everything Flexis does on its own. Jobs flow from sources (jobright) into source tabs, pipelines copy
              them onto profile sheets and generate resumes, and Mail Check sorts incoming mail. It all runs on the
              server, so it keeps going when this page or your browser is closed.
            </Typography>
          </Stack>

          <Tabs
            value={tab}
            onChange={(_event, value: AutomationTab) =>
              setSearchParams(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.set("tab", value);
                  return next;
                },
                { replace: true },
              )
            }
          >
            <Tab
              value="sources"
              label={<BusyLabel label="Sources" busy={Boolean(jobright.data?.running)} busyTitle="Fetching jobs" />}
            />
            <Tab
              value="pipelines"
              label={<BusyLabel label="Pipelines" busy={pipelines.running !== null} busyTitle="Pipeline run in progress" />}
            />
            <Tab value="mail" label="Mail Check" />
            <Tab value="unlock" label="Status unlock" />
          </Tabs>

          {tab === "sources" ? <SourceAutomationCard /> : null}
          {tab === "pipelines" ? <PipelineAutomationCard /> : null}
          {tab === "mail" ? <MailCheckAutomationCard /> : null}
          {tab === "unlock" ? <StatusUnlockCard /> : null}
        </Stack>
      </Container>
    </Box>
  );
}
