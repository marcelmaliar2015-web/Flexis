import { MailConfirmationStats } from "@/features/jobApplication/MailConfirmationStats";
import { useTimeZone } from "@/shared/time/useTimeZone";
import { SectionCard } from "@/ui/page";

/** How many Applied rows a confirmation mail backs up, per day, and how long after adding a row it was applied. */
export function StatisticsApplicationsTab({ profileId }: { profileId: string | "all" }) {
  const timeZone = useTimeZone();
  return (
    <SectionCard>
      <MailConfirmationStats profileIds={profileId === "all" ? [] : [profileId]} timeZone={timeZone} />
    </SectionCard>
  );
}
