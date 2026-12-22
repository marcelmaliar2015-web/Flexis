import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import { CatalogItemsPanel } from "@/features/jobApplication/CatalogItemsPanel";
import { ProfileInfoPanel } from "@/features/jobApplication/ProfileInfoPanel";
import { getJobFinancialBoard, jobFinancialQueryKey } from "@/shared/api/financial";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { appPaths } from "@/shared/config/paths";

export function JobApplicationProfilesTab() {
  const boardQuery = useQuery({
    queryKey: jobFinancialQueryKey,
    queryFn: getJobFinancialBoard,
  });
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;

  return (
    <Stack spacing={3}>
      {!connected && connectionQuery.isSuccess ? (
        <Alert
          severity="info"
          action={
            <Button size="small" variant="text" component={RouterLink} to={`${appPaths.settings}?tab=job-application`}>
              Open Settings
            </Button>
          }
        >
          Connect Gmail on Settings to create, edit, or delete profiles.
        </Alert>
      ) : null}
      <CatalogItemsPanel
        kind="profiles"
        heading="Profiles"
        itemLabel="profile"
        actionsEnabled={connected}
        description="Each profile is a Google Sheet. Pipeline lists its pairings with source locations; open one for rates, apply status, and banned companies."
        pairings={boardQuery.data?.rows ?? []}
      />
      <ProfileInfoPanel actionsEnabled={connected} />
    </Stack>
  );
}
