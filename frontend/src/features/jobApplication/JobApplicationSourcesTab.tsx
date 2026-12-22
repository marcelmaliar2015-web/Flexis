import Alert from "@mui/material/Alert";
import Stack from "@mui/material/Stack";
import { useQuery } from "@tanstack/react-query";
import { CatalogItemsPanel } from "@/features/jobApplication/CatalogItemsPanel";
import { JobrightPanel } from "@/features/jobApplication/JobrightPanel";
import { SourceLocationsPanel } from "@/features/jobApplication/SourceLocationsPanel";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";

export function JobApplicationSourcesTab() {
  const connectionQuery = useQuery({
    queryKey: googleConnectionQueryKey,
    queryFn: getGoogleConnection,
  });
  const connected = connectionQuery.data?.connected === true;

  return (
    <Stack spacing={4}>
      {!connected && connectionQuery.isSuccess ? (
        <Alert severity="info">Connect Gmail on Settings to create, edit, or delete sources.</Alert>
      ) : null}
      <CatalogItemsPanel
        kind="sources"
        heading="Sources"
        itemLabel="source"
        actionsEnabled={connected}
        description="Each source is a Google Sheet with one tab per location. Columns: Company Name, Position, Link, JD, Added. Added is the time the row arrived; rows pasted by hand get the time Flexis first saw them."
      />
      <SourceLocationsPanel actionsEnabled={connected} />
      <JobrightPanel actionsEnabled={connected} />
    </Stack>
  );
}
