import Alert from "@mui/material/Alert";
import Skeleton from "@mui/material/Skeleton";
import { useQuery } from "@tanstack/react-query";
import { MailInsightsView } from "@/features/mailCheck/insights/MailInsightsView";
import { userFacingError } from "@/shared/api/errors";
import { getMailCheckSettings, mailCheckSettingsQueryKey } from "@/shared/api/mailCheck";

/** Mail Check statistics (moved here from Mail Check → Inbox): labelled mail over time, by label and mailbox. */
export function StatisticsMailCheckTab() {
  const settingsQuery = useQuery({ queryKey: mailCheckSettingsQueryKey, queryFn: getMailCheckSettings });
  if (settingsQuery.isPending) {
    return <Skeleton variant="rounded" height={360} />;
  }

  if (settingsQuery.isError) {
    return <Alert severity="error">{userFacingError(settingsQuery.error) ?? "Couldn't load Mail Check."}</Alert>;
  }

  const mailboxes = settingsQuery.data?.mailboxes ?? [];
  if (mailboxes.length === 0) {
    return <Alert severity="info">Connect a mailbox on Mail Check → Settings to see mail statistics.</Alert>;
  }

  return <MailInsightsView mailboxes={mailboxes} />;
}
