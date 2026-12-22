import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { styled } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { userFacingError } from "@/shared/api/errors";
import { appPaths } from "@/shared/config/paths";
import {
  checkJobrightSession,
  clearJobrightSession,
  getJobright,
  jobrightQueryKey,
  saveJobrightSession,
  saveJobrightSettings,
} from "@/shared/api/jobright";
import { jobCatalogQueryKey, listJobCatalogItems } from "@/shared/api/jobCatalog";
import { formatDateTime } from "@/shared/time/formatTime";
import { useTimeZone } from "@/shared/time/useTimeZone";
import type { JobrightFilters, JobrightStatus } from "@/shared/types/jobright";
import { scheduleLabel } from "@/features/automation/SourceAutomationCard";
import { JobrightFiltersSection, onePerCompanyDaysValid } from "@/features/jobApplication/JobrightFiltersSection";

const Card = styled(Box)(({ theme }) => ({
  border: `1px solid ${theme.palette.divider}`,
  backgroundColor: theme.palette.background.paper,
  borderRadius: theme.shape.borderRadius,
  padding: theme.spacing(2.5),
}));

const Steps = styled("ol")(({ theme }) => ({
  margin: 0,
  paddingLeft: theme.spacing(2.5),
  "& li": { marginBottom: theme.spacing(0.75) },
}));

const JOBRIGHT_FEED_URL = "https://jobright.ai/jobs/recommend";

export function JobrightPanel({ actionsEnabled }: { actionsEnabled: boolean }) {
  const queryClient = useQueryClient();
  const timeZone = useTimeZone();
  const statusQuery = useQuery({
    queryKey: jobrightQueryKey,
    queryFn: getJobright,
    refetchInterval: (query) => (query.state.data?.running ? 2000 : 60_000),
  });
  const status = statusQuery.data;
  const sourcesQuery = useQuery({
    queryKey: jobCatalogQueryKey("sources"),
    queryFn: () => listJobCatalogItems("sources"),
  });
  const sources = sourcesQuery.data ?? [];

  const [sessionDialogOpen, setSessionDialogOpen] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const [draft, setDraft] = useState<JobrightFilters | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Start the form from the saved filters, and follow them until the user edits something.
  const savedFilters = status?.filters ?? null;
  const filters = draft ?? savedFilters;
  const dirty = draft !== null && savedFilters !== null && JSON.stringify(draft) !== JSON.stringify(savedFilters);

  function applyStatus(next: JobrightStatus) {
    queryClient.setQueryData(jobrightQueryKey, next);
  }

  const settingsMutation = useMutation({
    mutationFn: saveJobrightSettings,
    onSuccess: (next) => {
      applyStatus(next);
      setDraft(null);
      setSettingsError(null);
      setSavedNotice(true);
    },
    onError: (error) => setSettingsError(userFacingError(error)),
  });
  const checkMutation = useMutation({
    mutationFn: checkJobrightSession,
    onSuccess: applyStatus,
    onError: (error) => setRunError(userFacingError(error)),
  });
  const clearMutation = useMutation({
    mutationFn: clearJobrightSession,
    onSuccess: (next) => {
      applyStatus(next);
      setConfirmDisconnect(false);
    },
  });

  if (!status || !filters) {
    return (
      <Card>
        <Typography variant="body2" color="text.secondary">
          {statusQuery.isError ? userFacingError(statusQuery.error) : "Loading jobright…"}
        </Typography>
      </Card>
    );
  }

  const canSave = actionsEnabled && dirty && onePerCompanyDaysValid(filters.onePerCompanyDays);
  const running = status.running;
  const savedTarget = status.sourceId !== null && status.locationSheetId !== null;
  const savedSourceTitle = sources.find((item) => item.id === status.sourceId)?.title ?? "the source";

  function update(next: JobrightFilters) {
    setSavedNotice(false);
    setDraft(next);
  }

  return (
    <Card>
      <Stack spacing={2.5}>
        <Stack direction="row" spacing={2} sx={{ alignItems: "flex-start", justifyContent: "space-between" }}>
          <Stack spacing={0.5}>
            <Typography variant="h6" component="h2">
              jobright.ai fetch engine
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Connect jobright and choose which jobs count. When and where jobs are fetched is set on{" "}
              <Link component={RouterLink} to={appPaths.automationSourcesTab}>
                Automation → Sources
              </Link>
              .
            </Typography>
          </Stack>
          <SessionChip status={status} />
        </Stack>

        <Divider />

        {/* Step 1: session */}
        <Stack spacing={1.25}>
          <Typography variant="subtitle1">1. jobright session</Typography>
          {status.sessionState === "expired" ? (
            <Alert severity="warning">
              Your jobright session expired. Log in to jobright.ai in your browser and paste a fresh session.
            </Alert>
          ) : null}
          {status.hasSession ? (
            <Stack spacing={1}>
              <Typography variant="body2">
                {status.sessionCheckedAt
                  ? `Last checked ${formatDateTime(status.sessionCheckedAt, timeZone)}.`
                  : "Session saved."}{" "}
                Stored encrypted. It keeps working until it expires or you log out of jobright in your browser.
              </Typography>
              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", rowGap: 1 }}>
                <Button
                  variant="outlined"
                  disabled={!actionsEnabled || checkMutation.isPending}
                  loading={checkMutation.isPending}
                  onClick={() => checkMutation.mutate()}
                >
                  Check session
                </Button>
                <Button
                  variant={status.sessionState === "expired" ? "contained" : "outlined"}
                  disabled={!actionsEnabled}
                  onClick={() => setSessionDialogOpen(true)}
                >
                  Paste new session
                </Button>
                <Button variant="text" color="error" disabled={!actionsEnabled} onClick={() => setConfirmDisconnect(true)}>
                  Disconnect
                </Button>
              </Stack>
            </Stack>
          ) : (
            <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 1 }}>
              <Button disabled={!actionsEnabled} onClick={() => setSessionDialogOpen(true)}>
                Connect jobright
              </Button>
              <Typography variant="body2" color="text.secondary">
                You copy one value from your browser. It takes about a minute.
              </Typography>
            </Stack>
          )}
          {runError ? <Alert severity="error">{runError}</Alert> : null}
        </Stack>

        <Divider />

        {/* Fetching summary: the settings live on Automation → Sources */}
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
            <Typography variant="subtitle1">2. Fetching</Typography>
            <Button variant="outlined" size="small" component={RouterLink} to={appPaths.automationSourcesTab}>
              Open Automation → Sources
            </Button>
          </Stack>
          {running ? (
            <Stack spacing={0.75}>
              <LinearProgress />
              <Typography variant="body2" color="text.secondary">
                {running.trigger === "schedule" ? "Scheduled fetch: " : "Fetching: "}
                {running.message} · new {running.added}
              </Typography>
            </Stack>
          ) : (
            <Typography variant="body2" color="text.secondary">
              {savedTarget
                ? `${scheduleLabel(status.intervalHours)} into ${savedSourceTitle} · ${status.locationName}, up to ${status.maxNewJobs} new job(s) per fetch.`
                : "Not set up yet: choose the target tab and schedule on Automation → Sources."}
              {status.intervalHours > 0 && status.nextRunAt && savedTarget
                ? ` Next fetch about ${formatDateTime(status.nextRunAt, timeZone)}.`
                : ""}
              {status.lastRun ? ` Last fetch ${formatDateTime(status.lastRun.at, timeZone)}: ${status.lastRun.status === "ok" ? `${status.lastRun.added} added` : status.lastRun.status}.` : ""}
            </Typography>
          )}
        </Stack>

        <Divider />

        {/* Step 3: filters */}
        <Stack spacing={1.5}>
          <Typography variant="subtitle1">3. Filters</Typography>
          <Typography variant="body2" color="text.secondary">
            jobright picks the jobs in your feed using your active jobright filter
            {status.filterName ? (
              <>
                {" "}(now: <strong>{status.filterName}</strong>)
              </>
            ) : null}
            . To change job titles, locations, or remote/onsite, edit the filter on{" "}
            <Link href={JOBRIGHT_FEED_URL} target="_blank" rel="noopener noreferrer">
              jobright.ai
            </Link>
            , then click Check session to see the new name. The filters below narrow those jobs further.
          </Typography>
          <JobrightFiltersSection
            value={filters}
            defaults={status.defaultFilters}
            postedWithinOptions={status.postedWithinOptions}
            disabled={!actionsEnabled}
            onChange={update}
          />
          {settingsError ? <Alert severity="error">{settingsError}</Alert> : null}
          <Stack
            direction="row"
            spacing={2}
            sx={{
              alignItems: "center",
              position: "sticky",
              bottom: 0,
              py: 1,
              zIndex: 1,
              bgcolor: "background.paper",
            }}
          >
            <Button
              disabled={!canSave || settingsMutation.isPending}
              loading={settingsMutation.isPending}
              onClick={() =>
                settingsMutation.mutate({
                  sourceId: status.sourceId,
                  locationSheetId: status.locationSheetId,
                  maxNewJobs: status.maxNewJobs,
                  intervalHours: status.intervalHours,
                  // Order and fetch history are edited on Automation → Sources; keep the saved values.
                  filters: {
                    ...filters,
                    sort: status.filters.sort,
                    catchUpShortfall: status.filters.catchUpShortfall,
                    rememberChecked: status.filters.rememberChecked,
                    rememberDays: status.filters.rememberDays,
                  },
                })
              }
            >
              Save filters
            </Button>
            {dirty ? (
              <Button variant="text" onClick={() => setDraft(null)} disabled={settingsMutation.isPending}>
                Undo changes
              </Button>
            ) : null}
            <Typography variant="body2" color="text.secondary">
              {dirty
                ? "You have unsaved changes."
                : savedNotice
                  ? "Saved."
                  : "No unsaved changes."}
            </Typography>
          </Stack>
        </Stack>

      </Stack>

      <SessionDialog
        open={sessionDialogOpen}
        onClose={() => setSessionDialogOpen(false)}
        onSaved={(next) => {
          applyStatus(next);
          setSessionDialogOpen(false);
        }}
      />

      <Dialog open={confirmDisconnect} onClose={() => setConfirmDisconnect(false)} fullWidth maxWidth="xs">
        <DialogTitle>Disconnect jobright</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            Flexis forgets the saved session and stops scheduled fetches. Your settings and the rows already in your
            sheet stay.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="text" onClick={() => setConfirmDisconnect(false)} disabled={clearMutation.isPending}>
            Cancel
          </Button>
          <Button
            color="error"
            loading={clearMutation.isPending}
            disabled={clearMutation.isPending}
            onClick={() => clearMutation.mutate()}
          >
            Disconnect
          </Button>
        </DialogActions>
      </Dialog>

    </Card>
  );
}

function SessionChip({ status }: { status: JobrightStatus }) {
  if (status.running) {
    return <Chip label="Fetching…" color="info" size="small" />;
  }

  if (!status.hasSession) {
    return <Chip label="Not connected" size="small" />;
  }

  return status.sessionState === "expired" ? (
    <Chip label="Session expired" color="warning" size="small" />
  ) : (
    <Chip label="Connected" color="success" size="small" />
  );
}

function SessionDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (status: JobrightStatus) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: saveJobrightSession,
    onSuccess: (next) => {
      setValue("");
      setError(null);
      onSaved(next);
    },
    onError: (failure) => setError(userFacingError(failure)),
  });

  return (
    <Dialog
      open={open}
      onClose={mutation.isPending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{ transition: { onExited: () => setError(null) } }}
    >
      <DialogTitle>Connect jobright</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <Steps>
            <li>
              <Typography variant="body2">
                Open{" "}
                <Link href={JOBRIGHT_FEED_URL} target="_blank" rel="noopener noreferrer">
                  jobright.ai/jobs/recommend
                </Link>{" "}
                in Chrome or Edge while logged in.
              </Typography>
            </li>
            <li>
              <Typography variant="body2">
                Press <strong>F12</strong>, open the <strong>Network</strong> tab, then press <strong>F5</strong> to
                reload the page.
              </Typography>
            </li>
            <li>
              <Typography variant="body2">
                In the Network filter box type <code>list/jobs</code> and click the request that appears.
              </Typography>
            </li>
            <li>
              <Typography variant="body2">
                Under <strong>Headers → Request Headers</strong>, find <strong>cookie</strong>. Right-click its value
                and choose <strong>Copy value</strong> (or select it all and press Ctrl+C).
              </Typography>
            </li>
            <li>
              <Typography variant="body2">Paste it below and click Connect.</Typography>
            </li>
          </Steps>
          <TextField
            label="cookie value"
            placeholder="name=value; name=value; …"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            multiline
            minRows={3}
            maxRows={8}
            fullWidth
            autoFocus
            slotProps={{ htmlInput: { spellCheck: false, autoComplete: "off" } }}
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Alert severity="info">
            Flexis checks the session with jobright before saving and stores it encrypted. Treat it like a password: it
            gives access to your jobright account. Logging out of jobright in your browser ends this session, so close
            the tab instead of logging out.
          </Alert>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={onClose} disabled={mutation.isPending}>
          Cancel
        </Button>
        <Button
          disabled={value.trim().length === 0 || mutation.isPending}
          loading={mutation.isPending}
          onClick={() => mutation.mutate(value)}
        >
          Connect
        </Button>
      </DialogActions>
    </Dialog>
  );
}
