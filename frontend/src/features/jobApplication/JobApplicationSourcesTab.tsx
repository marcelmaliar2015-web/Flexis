import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import { useQuery } from "@tanstack/react-query";
import { Link as RouterLink } from "react-router-dom";
import { CatalogItemsPanel } from "@/features/jobApplication/CatalogItemsPanel";
import { SourceLocationsPanel } from "@/features/jobApplication/SourceLocationsPanel";
import { getGoogleConnection, googleConnectionQueryKey } from "@/shared/api/google";
import { appPaths } from "@/shared/config/paths";

export function JobApplicationSourcesTab() {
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
          Connect Gmail on Settings to create, edit, or delete sources.
        </Alert>
      ) : null}
      <CatalogItemsPanel
        kind="sources"
        heading="Sources"
        itemLabel="source"
        actionsEnabled={connected}
        description="Each source is a Google Sheet with one tab per location. Columns: Company Name, Position, Link, JD, Added. Added is when the row arrived; rows pasted by hand get the time Flexis first saw them."
      />
      <SourceLocationsPanel actionsEnabled={connected} />
      <Alert severity="info" variant="outlined">
        Fetching new jobs into these tabs (feeds, search presets, jobright, Himalayas, Greenhouse, Lever and Ashby) is set up on{" "}
        <Link component={RouterLink} to={appPaths.automationSourcesTab}>
          Automation → Sources
        </Link>
        .
      </Alert>
    </Stack>
  );
}
