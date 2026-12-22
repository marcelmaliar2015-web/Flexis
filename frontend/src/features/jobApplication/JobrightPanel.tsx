import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import LinearProgress from "@mui/material/LinearProgress";
import Link from "@mui/material/Link";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, ExternalLink, KeyRound, PlugZap, Radar, ShieldCheck, Unplug } from "lucide-react";
import { useState, type ReactNode } from "react";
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
import { ConfirmDialog, DialogHeading } from "@/features/jobApplication/jobApplicationUi";
import { CardSkeleton, ErrorState, SaveBar, SectionCard, StatusChip } from "@/ui/page";
import { monoFamily } from "@/ui/theme/tokens";

/** Numbered step block inside the panel. */
function Step({ number, title, actions, children }: { number: number; title: string; actions?: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: "28px minmax(0, 1fr)", columnGap: 1.5, "& + &": { pt: 2.5, mt: 2.5, borderTop: `1px solid ${theme.palette.divider}` } }}>
      <Box
        aria-hidden
        sx={{
          width: 28,
          height: 28,
          borderRadius: "8px",
          display: "grid",
          placeItems: "center",
          fontSize: 13,
          fontWeight: 700,
          color: "primary.main",
          bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.1),
        }}
      >
        {number}
      </Box>
      <Box sx={{ minWidth: 0, display: "grid", gap: 1.25 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", minHeight: 28 }}>
          <Typography component="h3" sx={{ fontSize: 15, fontWeight: 650, m: 0, flex: 1 }}>
            {title}
          </Typography>
          {actions}
        </Box>
        {children}
      </Box>
    </Box>
  );
}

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
    return statusQuery.isError ? (
      <SectionCard icon={<Radar size={17} />} title="jobright.ai fetch engine">
        <ErrorState compact message={userFacingError(statusQuery.error) ?? "jobright could not be loaded."} onRetry={() => void statusQuery.refetch()} retrying={statusQuery.isFetching} />
      </SectionCard>
    ) : (
      <CardSkeleton lines={6} />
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

  const saveFilters = () =>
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
    });

  return (
    <SectionCard
      icon={<Radar size={17} />}
      title="jobright.ai fetch engine"
      description={
        <>
          Connect jobright and choose which jobs count. When and where jobs are fetched is set on{" "}
          <Link component={RouterLink} to={appPaths.automationSourcesTab}>
            Automation → Sources
          </Link>
          .
        </>
      }
      actions={<SessionChip status={status} />}
    >
      <Box>
        <Step number={1} title="jobright session">
          {status.sessionState === "expired" ? (
            <Alert severity="warning">
              Your jobright session expired. Log in to jobright.ai in your browser and paste a fresh session.
            </Alert>
          ) : null}
          {status.hasSession ? (
            <>
              <Typography variant="body2" color="textSecondary">
                {status.sessionCheckedAt
                  ? `Last checked ${formatDateTime(status.sessionCheckedAt, timeZone)}.`
                  : "Session saved."}{" "}
                Stored encrypted. It keeps working until it expires or you log out of jobright in your browser.
              </Typography>
              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Button
                  variant="outlined"
                  size="small"
                  startIcon={<ShieldCheck size={15} />}
                  disabled={!actionsEnabled || checkMutation.isPending}
                  loading={checkMutation.isPending}
                  onClick={() => checkMutation.mutate()}
                >
                  Check session
                </Button>
                <Button
                  variant={status.sessionState === "expired" ? "contained" : "outlined"}
                  size="small"
                  startIcon={<KeyRound size={15} />}
                  disabled={!actionsEnabled}
                  onClick={() => setSessionDialogOpen(true)}
                >
                  Paste new session
                </Button>
                <Button variant="text" size="small" color="error" startIcon={<Unplug size={15} />} disabled={!actionsEnabled} onClick={() => setConfirmDisconnect(true)}>
                  Disconnect
                </Button>
              </Box>
            </>
          ) : (
            <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
              <Button startIcon={<PlugZap size={16} />} disabled={!actionsEnabled} onClick={() => setSessionDialogOpen(true)}>
                Connect jobright
              </Button>
              <Typography variant="body2" color="textSecondary">
                You copy one value from your browser. It takes about a minute.
              </Typography>
            </Box>
          )}
          {runError ? <Alert severity="error">{runError}</Alert> : null}
        </Step>

        <Step
          number={2}
          title="Fetching"
          actions={
            <Button variant="text" size="small" component={RouterLink} to={appPaths.automationSourcesTab} endIcon={<ExternalLink size={14} />}>
              Automation → Sources
            </Button>
          }
        >
          {running ? (
            <Box sx={{ display: "grid", gap: 0.75 }}>
              <LinearProgress aria-label="Fetching jobs" />
              <Typography variant="body2" color="textSecondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                {running.trigger === "schedule" ? "Scheduled fetch: " : "Fetching: "}
                {running.message} · new {running.added}
              </Typography>
            </Box>
          ) : (
            <Typography variant="body2" color="textSecondary">
              {savedTarget
                ? `${scheduleLabel(status.intervalHours)} into ${savedSourceTitle} · ${status.locationName}, up to ${status.maxNewJobs} new job(s) per fetch.`
                : "Not set up yet: choose the target tab and schedule on Automation → Sources."}
              {status.intervalHours > 0 && status.nextRunAt && savedTarget
                ? ` Next fetch about ${formatDateTime(status.nextRunAt, timeZone)}.`
                : ""}
              {status.lastRun ? ` Last fetch ${formatDateTime(status.lastRun.at, timeZone)}: ${status.lastRun.status === "ok" ? `${status.lastRun.added} added` : status.lastRun.status}.` : ""}
            </Typography>
          )}
        </Step>

        <Step
          number={3}
          title="Filters"
          actions={
            !dirty && savedNotice ? (
              <Box role="status" sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 13, color: "success.main", fontWeight: 550 }}>
                <CircleCheck size={15} /> Saved
              </Box>
            ) : undefined
          }
        >
          <Typography variant="body2" color="textSecondary">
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
        </Step>
      </Box>

      <SaveBar
        open={dirty}
        message="Unsaved filter changes"
        saveLabel="Save filters"
        onSave={saveFilters}
        onDiscard={() => setDraft(null)}
        saving={settingsMutation.isPending}
        saveDisabled={!canSave}
      />

      <SessionDialog
        open={sessionDialogOpen}
        onClose={() => setSessionDialogOpen(false)}
        onSaved={(next) => {
          applyStatus(next);
          setSessionDialogOpen(false);
        }}
      />

      <ConfirmDialog
        open={confirmDisconnect}
        icon={Unplug}
        title="Disconnect jobright?"
        description="Flexis forgets the saved session and stops scheduled fetches. Your settings and the rows already in your sheet stay."
        confirmLabel="Disconnect"
        pending={clearMutation.isPending}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => clearMutation.mutate()}
      />
    </SectionCard>
  );
}

function SessionChip({ status }: { status: JobrightStatus }) {
  if (status.running) {
    return <StatusChip status="Fetching…" tone="sky" />;
  }

  if (!status.hasSession) {
    return <StatusChip status="Not connected" tone="gray" />;
  }

  return status.sessionState === "expired" ? (
    <StatusChip status="Session expired" tone="amber" />
  ) : (
    <StatusChip status="Connected" tone="green" />
  );
}

const stepText = { fontSize: 13.5, lineHeight: "20px" } as const;

function SessionDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (status: JobrightStatus) => void;
}) {
  const theme = useTheme();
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
  const kbd = { fontFamily: monoFamily, fontSize: 12, px: 0.75, py: "1px", borderRadius: "4px", border: `1px solid ${theme.palette.divider}`, bgcolor: theme.palette.surface.subtle } as const;
  const steps: ReactNode[] = [
    <>
      Open{" "}
      <Link href={JOBRIGHT_FEED_URL} target="_blank" rel="noopener noreferrer">
        jobright.ai/jobs/recommend
      </Link>{" "}
      in Chrome or Edge while logged in.
    </>,
    <>
      Press <Box component="kbd" sx={kbd}>F12</Box>, open the <strong>Network</strong> tab, then press <Box component="kbd" sx={kbd}>F5</Box> to reload the page.
    </>,
    <>
      In the Network filter box type <Box component="code" sx={kbd}>list/jobs</Box> and click the request that appears.
    </>,
    <>
      Under <strong>Headers → Request Headers</strong>, find <strong>cookie</strong>. Right-click its value and choose <strong>Copy value</strong> (or select it all and press <Box component="kbd" sx={kbd}>Ctrl+C</Box>).
    </>,
    <>Paste it below and click Connect.</>,
  ];

  return (
    <Dialog
      open={open}
      onClose={mutation.isPending ? undefined : onClose}
      fullWidth
      maxWidth="sm"
      slotProps={{ transition: { onExited: () => setError(null) } }}
    >
      <DialogHeading icon={PlugZap} title="Connect jobright" description="Copy your jobright session from the browser once; Flexis checks it before saving." onClose={onClose} closeDisabled={mutation.isPending} />
      <DialogContent>
        <Box sx={{ display: "grid", gap: 2, pt: 0.5 }}>
          <Box component="ol" sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: 1.25 }}>
            {steps.map((step, index) => (
              <Box component="li" key={index} sx={{ display: "grid", gridTemplateColumns: "22px minmax(0, 1fr)", gap: 1.25, alignItems: "start" }}>
                <Box aria-hidden sx={{ width: 22, height: 22, borderRadius: "50%", display: "grid", placeItems: "center", fontSize: 12, fontWeight: 700, color: "primary.main", bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.16 : 0.1), mt: "-1px" }}>
                  {index + 1}
                </Box>
                <Box sx={stepText}>{step}</Box>
              </Box>
            ))}
          </Box>
          <TextField
            label="Cookie value"
            placeholder="name=value; name=value; …"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            multiline
            minRows={3}
            maxRows={8}
            fullWidth
            autoFocus
            slotProps={{ htmlInput: { spellCheck: false, autoComplete: "off", style: { fontFamily: monoFamily, fontSize: 12.5 } } }}
          />
          {error ? <Alert severity="error">{error}</Alert> : null}
          <Alert severity="info" icon={<ShieldCheck size={18} />}>
            Flexis checks the session with jobright before saving and stores it encrypted. Treat it like a password: it
            gives access to your jobright account. Logging out of jobright in your browser ends this session, so close
            the tab instead of logging out.
          </Alert>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button variant="text" color="inherit" onClick={onClose} disabled={mutation.isPending}>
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
