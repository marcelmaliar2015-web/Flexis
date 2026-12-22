import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useQuery } from "@tanstack/react-query";
import { MailPlus } from "lucide-react";
import { Link as RouterLink } from "react-router-dom";
import { MailInsightsView } from "@/features/mailCheck/insights/MailInsightsView";
import { userFacingError } from "@/shared/api/errors";
import { getMailCheckSettings, mailCheckSettingsQueryKey } from "@/shared/api/mailCheck";
import { appPaths } from "@/shared/config/paths";
import { CardSkeleton, EmptyState, ErrorState, SectionCard, StatTileSkeleton } from "@/ui/page";

/** Mail Check statistics (moved here from Mail Check → Inbox): labelled mail over time, by label and mailbox. */
export function StatisticsMailCheckTab() {
  const settingsQuery = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings });
  if (settingsQuery.isPending) {
    return (
      <Box sx={{ display: "grid", gap: 2 }}>
        <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }}>
          {[0, 1, 2, 3].map((key) => (
            <StatTileSkeleton key={key} />
          ))}
        </Box>
        <CardSkeleton lines={6} />
      </Box>
    );
  }

  if (settingsQuery.isError) {
    return (
      <SectionCard>
        <ErrorState
          message={userFacingError(settingsQuery.error) ?? "Couldn't load Mail Check."}
          onRetry={() => void settingsQuery.refetch()}
          retrying={settingsQuery.isFetching}
          compact
        />
      </SectionCard>
    );
  }

  const mailboxes = settingsQuery.data?.mailboxes ?? [];
  if (mailboxes.length === 0) {
    return (
      <SectionCard>
        <EmptyState
          icon={MailPlus}
          title="No mailbox connected"
          description="Connect a mailbox on Mail Check settings to see mail statistics."
          action={
            <Button component={RouterLink} to={`${appPaths.settings}?tab=mail-check`} variant="contained">
              Connect a mailbox
            </Button>
          }
        />
      </SectionCard>
    );
  }

  return <MailInsightsView mailboxes={mailboxes} />;
}
