import Stack from "@mui/material/Stack";
import { JobApplicationFinancialDefaultsCard } from "@/features/jobApplication/JobApplicationFinancialDefaultsCard";
import { JobApplicationGmailCard } from "@/features/jobApplication/JobApplicationGmailCard";

export function JobApplicationSettingsTab() {
  return (
    <Stack spacing={3}>
      <JobApplicationGmailCard />
      <JobApplicationFinancialDefaultsCard />
    </Stack>
  );
}
