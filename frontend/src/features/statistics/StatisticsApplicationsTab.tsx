import { MailConfirmationStats } from "@/features/jobApplication/MailConfirmationStats";
import { Panel } from "@/shared/ui/charts";
import { useTimeZone } from "@/shared/time/useTimeZone";

/** How many Applied rows a confirmation mail backs up, per day, and how long after adding a row it was applied. */
export function StatisticsApplicationsTab({ profileId }: { profileId: string | "all" }) {
  const timeZone = useTimeZone();
  return (
    <Panel>
      <MailConfirmationStats profileIds={profileId === "all" ? [] : [profileId]} timeZone={timeZone} />
    </Panel>
  );
}
